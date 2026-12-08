// Register clips after documenting the source, rights holder and licence.
// For local files, paths are relative to the app document directory.
const videos = {
  // exerciseId: { path: 'demonstrations/name.mp4', credit: 'Rights holder', licence: 'Licence or permission' },
  // exerciseId: { url: 'https://approved-host/path.mp4', credit: 'Rights holder', licence: 'Licence or permission' },
};

function resolveVideo(entry, documentUri) {
  if (typeof entry?.credit !== 'string' || !entry.credit.trim() ||
      typeof entry.licence !== 'string' || !entry.licence.trim()) return null;
  if (typeof entry.url === 'string') {
    try {
      const url = new URL(entry.url);
      if (url.protocol === 'https:' && !url.username && !url.password) return { uri: url.href, remote: true, credit: entry.credit, licence: entry.licence };
    } catch {
      return null;
    }
  }
  if (typeof entry.path !== 'string' || !/^demonstrations\/(?:[\w-]+\/)*[\w-]+\.mp4$/i.test(entry.path) ||
      typeof documentUri !== 'string' || !documentUri.startsWith('file://')) return null;
  return { uri: `${documentUri.replace(/\/$/, '')}/${entry.path}`, remote: false, credit: entry.credit, licence: entry.licence };
}

function exerciseVideo(id, documentUri) {
  return resolveVideo(videos[id], documentUri);
}

module.exports = { exerciseVideo, resolveVideo, videos };
