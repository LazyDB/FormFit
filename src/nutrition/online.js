const F = require('./foods');
const FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity,serving_quantity_unit,product_quantity_unit,image_front_small_url';
const headers = { 'User-Agent': 'FormFit/2.3 (com.formfit.fitness)', Accept:'application/json' };
const ttl = 7*24*60*60*1000;

function normalizeProduct(product) {
  const code = String(product?.code || '');
  const name = typeof product?.product_name === 'string' ? product.product_name.trim() : '';
  if (!/^\d{8,14}$/.test(code) || !name) return null;
  const n = product.nutriments || {};
  const liquid = /^(ml|cl|dl|l)$/i.test(String(product.product_quantity_unit || '')) ||
    /\b(ml|cl|dl|l)\b/i.test(String(product.serving_size || ''));
  const unit = liquid ? 'ml' : 'g';
  const match = String(product.serving_size || '').match(/(\d+(?:[.,]\d+)?)\s*(ml|g)\b/i);
  const declared = product.serving_quantity_unit;
  const labelAmount = declared === unit ? F.asNumber(product.serving_quantity) : match?.[2].toLowerCase() === unit ? Number(match[1].replace(',','.')) : null;
  const number = key => F.asNumber(n[`${key}_100g`]);
  const mg = key => { const amount = number(key); return amount == null ? null : amount*1000; };
  const brand = typeof product.brands === 'string' ? product.brands.trim().split(',')[0] : '';
  const picture = /^https:\/\/images\.openfoodfacts\.org\//.test(product.image_front_small_url || '') ? product.image_front_small_url : undefined;
  return { id:`off-${code}`, code, name:brand ? `${name} · ${brand}` : name, source:'Open Food Facts', amount:100, unit, labelAmount,
    labelUnit:unit, picture, kcal:number('energy-kcal') ?? (number('energy-kj') == null ? null : Math.round(number('energy-kj')/4.184)),
    protein:number('proteins'),carbs:number('carbohydrates'),fat:number('fat'),fibre:number('fiber'),sugar:number('sugars'),
    sodium:mg('sodium'),calcium:mg('calcium'),iron:mg('iron'),potassium:mg('potassium') };
}
async function json(url, fetcher, maxWait) {
  const controller = new AbortController();
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => { reject(new Error('Food lookup timed out.')); controller.abort(); }, maxWait);
    });
    const request = fetcher(url,{headers,signal:controller.signal}).then(response=>{
      if (!response.ok) throw new Error(response.status===404 ? 'Product not found.' : 'Open Food Facts is temporarily unavailable.');
      return response.json();
    });
    return await Promise.race([request,timeout]);
  } finally {
    clearTimeout(timer);
  }
}
function createLookup({ fetcher=(...args)=>fetch(...args), now=Date.now, timeout=8000 }={}) {
  const next = { barcode:0, search:0 };
  async function request(kind,key,cache,force) {
    const cached = cache?.[`${kind}:${key}`];
    if (!force && cached && now()-cached.time < ttl) return {items:cached.items,cached:true};
    if (now()<next[kind]) return {error:'Wait a few seconds before trying again.',items:cached?.items || [],cached:!!cached};
    next[kind] = now()+(kind==='barcode' ? 4300 : 6500);
    try {
      const query = kind==='barcode'
        ? `https://world.openfoodfacts.org/api/v2/product/${key}.json?fields=${encodeURIComponent(FIELDS)}`
        : `https://search.openfoodfacts.org/search?q=${encodeURIComponent(key)}&page_size=12&fields=${encodeURIComponent(FIELDS)}`;
      const body = await json(query,fetcher,timeout);
      const products = kind==='barcode' ? [body.product && {...body.product,code:body.product.code || key}] : body.hits;
      if (!Array.isArray(products) || products.length && kind==='search' && !products.some(item=>item?.code)) throw new Error('Unexpected product response.');
      const unique = new Map(products.map(normalizeProduct).filter(Boolean).map(item=>[item.id,item]));
      const items = [...unique.values()];
      if (!items.length) return {items,error:'No usable product found. Check the label or enter it manually.'};
      return {items,cacheEntry:{key:`${kind}:${key}`,time:now(),items}};
    } catch(error) {
      return {error:cached ? 'Network unavailable. Showing cached results.' : `${error.message === 'Food lookup timed out.' ? error.message : 'Product lookup unavailable.'} You can log a food manually.`,
        items:cached?.items || [],cached:!!cached};
    }
  }
  return {
    barcode(code,cache,force=false) {
      const key=String(code).trim();
      return /^\d{8,14}$/.test(key) ? request('barcode',key,cache,force) : Promise.resolve({items:[],error:'Use an 8–14 digit barcode.'});
    },
    search(query,cache,australia=false) {
      const text=query.trim().replace(/[^\p{L}\p{N} &'’-]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,80);
      const key=australia ? `${text} countries_tags:"en:australia"` : text;
      return text.length>=2 ? request('search',key,cache,false) : Promise.resolve({items:[],error:'Enter at least two characters.'});
    },
  };
}
function cacheProduct(cache,entry) {
  const {key,...data}=entry;
  return Object.fromEntries(Object.entries({...cache,[key]:data}).sort((a,b)=>b[1].time-a[1].time).slice(0,36));
}
const lookup=createLookup();
module.exports={normalizeProduct,createLookup,cacheProduct,lookup};
