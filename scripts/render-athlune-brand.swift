import AppKit
import CoreText
import ImageIO
import UniformTypeIdentifiers

struct Layer {
    let path: CGPath
    let color: String
}

let output = URL(fileURLWithPath: "assets", isDirectory: true)
let brand = output.appendingPathComponent("athlune", isDirectory: true)
try FileManager.default.createDirectory(at: brand, withIntermediateDirectories: true)
let carbon = "#101113", ice = "#F5F6F8", blue = "#79A7FF", steel = "#38404D"
let original = try String(contentsOf: output.appendingPathComponent("logo.svg"), encoding: .utf8)
let pathPattern = try NSRegularExpression(pattern: #"<path d="([^"]+)" fill="([^"]+)"/>"#)
let tokenPattern = try NSRegularExpression(pattern: #"[MLHVZ]|-?\d+(?:\.\d+)?"#)
func polygon(_ geometry: String) -> CGPath {
    let values = tokenPattern.matches(in: geometry, range: NSRange(geometry.startIndex..., in: geometry))
        .map { String(geometry[Range($0.range, in: geometry)!]) }
    let path = CGMutablePath()
    var index = 0
    func number() -> CGFloat {
        defer { index += 1 }
        return CGFloat(Double(values[index])!)
    }
    while index < values.count {
        let command = values[index]
        index += 1
        switch command {
        case "M": path.move(to: CGPoint(x: number(), y: number()))
        case "L": path.addLine(to: CGPoint(x: number(), y: number()))
        case "H": path.addLine(to: CGPoint(x: number(), y: path.currentPoint.y))
        case "V": path.addLine(to: CGPoint(x: path.currentPoint.x, y: number()))
        case "Z": path.closeSubpath()
        default: fatalError("Unsupported symbol command \(command)")
        }
    }
    return path
}
let symbol = pathPattern.matches(in: original, range: NSRange(original.startIndex..., in: original)).map {
    Layer(path: polygon(String(original[Range($0.range(at: 1), in: original)!])),
          color: String(original[Range($0.range(at: 2), in: original)!]))
}
precondition(symbol.count == 2)
let inter = CGFont(CGDataProvider(url: output.appendingPathComponent("apex/Inter-Bold.ttf") as CFURL)!)!
let face = CTFontCreateWithGraphicsFont(inter, 64, nil, nil)
let letters = Array("ATHLUNE".utf16)
var glyphs = Array(repeating: CGGlyph(), count: letters.count)
CTFontGetGlyphsForCharacters(face, letters, &glyphs, letters.count)
var advances = Array(repeating: CGSize.zero, count: letters.count)
CTFontGetAdvancesForGlyphs(face, .horizontal, glyphs, &advances, glyphs.count)
let lettering = CGMutablePath()
var cursor: CGFloat = 0
for (glyph, advance) in zip(glyphs, advances) {
    if let outline = CTFontCreatePathForGlyph(face, glyph, nil) {
        lettering.addPath(outline, transform: CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: cursor, ty: 0))
    }
    cursor += advance.width + 2.6
}

func place(_ path: CGPath, center: CGPoint, scale: CGFloat) -> CGPath {
    let bounds = path.boundingBoxOfPath
    var transform = CGAffineTransform(a: scale, b: 0, c: 0, d: scale,
                                      tx: center.x - bounds.midX * scale, ty: center.y - bounds.midY * scale)
    return path.copy(using: &transform)!
}
let combined = CGMutablePath()
symbol.forEach { combined.addPath($0.path) }
func mark(_ x: CGFloat, _ y: CGFloat, _ scale: CGFloat, colors: [String]? = nil) -> [Layer] {
    let bounds = combined.boundingBoxOfPath
    var transform = CGAffineTransform(a: scale, b: 0, c: 0, d: scale,
                                      tx: x - bounds.midX * scale, ty: y - bounds.midY * scale)
    return symbol.enumerated().map { index, layer in
        Layer(path: layer.path.copy(using: &transform)!, color: colors?[index] ?? layer.color)
    }
}
func color(_ hex: String) -> CGColor {
    let rgb = UInt32(hex.dropFirst(), radix: 16)!
    return CGColor(srgbRed: Double((rgb >> 16) & 255) / 255, green: Double((rgb >> 8) & 255) / 255,
                   blue: Double(rgb & 255) / 255, alpha: 1)
}
func png(_ url: URL, _ width: Int, _ height: Int, _ layers: [Layer], background: String? = nil) {
    let bitmap = background == nil ? CGImageAlphaInfo.premultipliedLast : CGImageAlphaInfo.noneSkipLast
    let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: bitmap.rawValue)!
    if let background {
        context.setFillColor(color(background))
        context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    }
    context.translateBy(x: 0, y: CGFloat(height))
    context.scaleBy(x: 1, y: -1)
    for shape in layers {
        context.setFillColor(color(shape.color))
        context.addPath(shape.path)
        context.fillPath()
    }
    let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(destination, context.makeImage()!, nil)
    precondition(CGImageDestinationFinalize(destination))
}
func pathData(_ path: CGPath) -> String {
    var commands: [String] = []
    path.applyWithBlock { element in
        let item = element.pointee
        let command: String
        let count: Int
        switch item.type {
        case .moveToPoint: (command, count) = ("M", 1)
        case .addLineToPoint: (command, count) = ("L", 1)
        case .addQuadCurveToPoint: (command, count) = ("Q", 2)
        case .addCurveToPoint: (command, count) = ("C", 3)
        case .closeSubpath: (command, count) = ("Z", 0)
        @unknown default: fatalError("Unsupported outline")
        }
        commands.append(command + (0..<count).map {
            let point = item.points[$0]
            return String(format: "%.3f %.3f", locale: Locale(identifier: "en_US_POSIX"), point.x, point.y)
        }.joined(separator: " "))
    }
    return commands.joined(separator: " ")
}
func lockup(_ name: String, _ width: Int, _ height: Int, _ layers: [Layer]) throws {
    let body = layers.map { "<path d=\"\(pathData($0.path))\" fill=\"\($0.color)\"/>" }.joined(separator: "\n  ")
    let svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 \(width) \(height)\" role=\"img\" aria-label=\"ATHLUNE\">\n  \(body)\n</svg>\n"
    try svg.write(to: brand.appendingPathComponent("\(name).svg"), atomically: true, encoding: .utf8)
    png(brand.appendingPathComponent("\(name).png"), width, height, layers)
}
func word(_ x: CGFloat, _ y: CGFloat, _ scale: CGFloat, _ color: String = ice) -> Layer {
    Layer(path: place(lettering, center: CGPoint(x: x, y: y), scale: scale), color: color)
}

png(output.appendingPathComponent("brand-mark.png"), 512, 512, mark(256, 256, 4.65))
png(brand.appendingPathComponent("logo-light-transparent.png"), 512, 512, mark(256, 256, 4.65, colors: [steel,blue]))
png(brand.appendingPathComponent("logo-dark.png"), 512, 512, mark(256, 256, 4), background: carbon)
png(brand.appendingPathComponent("logo-light.png"), 512, 512, mark(256, 256, 4, colors: [steel,blue]), background: ice)
png(brand.appendingPathComponent("logo-monochrome.png"), 512, 512, mark(256, 256, 4, colors: [ice,ice]))
try lockup("logo-horizontal", 570, 144, mark(64, 72, 0.98) + [word(334, 72, 1.35)])
try lockup("logo-horizontal-light", 570, 144, mark(64, 72, 0.98, colors: [steel,blue]) + [word(334, 72, 1.35, carbon)])
try lockup("logo-stacked", 500, 284, mark(250, 104, 1.85) + [word(250, 216, 1.44)])
png(output.appendingPathComponent("icon.png"), 1024, 1024, mark(512, 512, 6.7), background: carbon)
png(brand.appendingPathComponent("ios-icon.png"), 1024, 1024, mark(512, 512, 6.7), background: carbon)
png(output.appendingPathComponent("adaptive-icon.png"), 1024, 1024, mark(512, 512, 5.2))
png(brand.appendingPathComponent("adaptive-background.png"), 1024, 1024, [], background: carbon)
png(output.appendingPathComponent("monochrome-icon.png"), 1024, 1024, mark(512, 512, 5.2, colors: ["#FFFFFF","#FFFFFF"]))
png(output.appendingPathComponent("splash.png"), 1024, 1024, mark(512, 512, 6.3))
png(brand.appendingPathComponent("notification-icon.png"), 96, 96, mark(48, 48, 0.84, colors: ["#FFFFFF","#FFFFFF"]))
png(brand.appendingPathComponent("favicon.png"), 64, 64, mark(32, 32, 0.51), background: carbon)
