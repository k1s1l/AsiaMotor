// Product catalogue — the store's real assortment.
//
// Source: the price list exported from 1C ("Asia_Motor_price_current_stock.xls"), converted by
// `npm run catalog:import` into catalog.json: name, article, 1C code, retail price in UAH,
// stock and the makes/models each product is listed under. Nothing here is made up: what the
// price list does not contain (descriptions, manufacturer, years) is simply not shown.
import data from './catalog.json'
import { findMake, findModel, type Car } from './vehicles'
import { asset } from '../lib/asset'

export type Lang = 'ua' | 'ru'
type L = { ua: string; ru: string }

export interface Compat {
  make: string
  model: string
}

/** 'low' = one or two pieces left */
export type Stock = 'in' | 'low'

export interface Product {
  id: string
  slug: string
  /** the price list has one name per product; the same text is shown in both languages */
  name: L
  article: string
  /** 1C item code */
  code: string
  cat: string
  sub: string
  /** retail price, UAH */
  price: number
  currency: 'UAH'
  qty: number
  stock: Stock
  compat: Compat[]
  images: string[]
  /** 400 px copy of the first photo for cards (public/products/thumb/), when it is a local file */
  thumb?: string
}

/** date of the price list the catalogue was built from (YYYY-MM-DD) */
export const priceDate: string = data.priceDate

// ------------------------------------------------------------------ helpers
export const norm = (s: string) => s.toLowerCase().replace(/[\s\-_.()/\\,+*]/g, '')

const translit: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'e', ъ: '',
}
export function slugify(s: string) {
  return s
    .toLowerCase()
    .split('')
    .map((ch) => translit[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** 400 px copy of a local product photo (public/products/thumb/, made by the importer) */
export const thumbOf = (src: string) => (/^https?:\/\//.test(src) ? src : src.replace(/products\/([^/]+)\.[^.]+$/, 'products/thumb/$1.webp'))

export const products: Product[] = data.products.map((p) => ({
  id: p.id,
  slug: p.slug,
  name: { ua: p.name, ru: p.name },
  article: p.article,
  code: p.code,
  cat: p.cat,
  sub: p.sub,
  price: p.price,
  currency: 'UAH',
  qty: p.qty,
  stock: p.qty <= 2 ? 'low' : 'in',
  compat: p.cars.map((c) => {
    const [make, model] = c.split('/')
    return { make, model }
  }),
  // local files are served from public/, links from the price list are used as they are
  images: p.images.map((src) => (/^https:\/\//.test(src) ? src : asset(src))),
  thumb: p.images[0] && !/^https:\/\//.test(p.images[0]) ? asset(thumbOf(p.images[0])) : undefined,
}))

const bySlug = new Map(products.map((p) => [p.slug, p]))
const byId = new Map(products.map((p) => [p.id, p]))
export const getProduct = (slug: string) => bySlug.get(slug)
export const getProductById = (id: string) => byId.get(id)

// ------------------------------------------------------------------ compatibility
export type Fit = 'yes' | 'no'

/** Listed for this car in the price list? Nothing else counts as a fit. */
export function fit(p: Product, car: Car): Fit {
  return p.compat.some((c) => c.make === car.make && c.model === car.model) ? 'yes' : 'no'
}

export function compatLabel(c: Compat) {
  const mk = findMake(c.make)
  const md = findModel(mk, c.model)
  return `${mk?.name ?? c.make} ${md?.name ?? c.model}`
}

/** compatibility grouped by make: "Haval: H6, H6-2gr" */
export function compatByMake(p: Product) {
  const m = new Map<string, string[]>()
  for (const c of p.compat) {
    const mk = findMake(c.make)
    const name = mk?.name ?? c.make
    m.set(name, [...(m.get(name) ?? []), findModel(mk, c.model)?.name ?? c.model])
  }
  return [...m.entries()]
}

// ------------------------------------------------------------------ querying
export type Sort = 'relevance' | 'price-asc' | 'price-desc' | 'name'

export interface Query {
  cat?: string
  sub?: string
  q?: string
  car?: Car | null
  make?: string
  priceMin?: number
  priceMax?: number
  sort?: Sort
}

/**
 * Search key: lower case, Ukrainian and Russian spellings folded together (і/ї/ы → и, є/э → е, ґ → г),
 * and Cyrillic letters that look Latin mapped to Latin, so "Т11" typed in Cyrillic finds "T11".
 */
const FOLD: Record<string, string> = { і: 'и', ї: 'и', ы: 'и', й: 'и', є: 'е', э: 'е', ё: 'е', ґ: 'г', ь: '', ъ: '', "'": '', 'ʼ': '', '’': '', а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', х: 'x', у: 'y' }
const fold = (s: string) => norm(s).replace(/[іїыйєэёґьъ'ʼ’авекмнорстху]/g, (ch) => FOLD[ch])

/**
 * The price list names parts mostly in Russian; buyers type Ukrainian. Stems on the left are
 * Ukrainian (or a second Russian word), on the right the stem used in the names.
 */
const SYNONYMS: [string, string][] = [
  ['важел', 'рычаг'], ['важил', 'рычаг'], ['гальм', 'тормоз'], ['лихтар', 'фонар'], ['дзеркал', 'зеркал'], ['свичк', 'свеч'], ['свичок', 'свеч'],
  ['зчепл', 'сцепл'], ['пидшипн', 'подшипн'], ['кульов', 'шаров'], ['склоочисн', 'стеклоочист'], ['двирник', 'дворник'], ['щитк', 'щетк'],
  ['двер', 'двер'], ['крил', 'крыл'], ['мастил', 'смазк'], ['олив', 'масл'], ['паливн', 'топлив'], ['рульов', 'рулев'], ['пильник', 'пыльник'],
  ['ланцюг', 'цеп'], ['ремин', 'ремен'], ['ремен', 'ремн'], ['кришк', 'крышк'], ['скло', 'стекл'], ['повитрян', 'воздушн'], ['двигун', 'двигател'],
  ['ущильн', 'уплотн'], ['вижимн', 'выжимн'], ['пидрамн', 'подрамн'], ['натягувач', 'натяжит'], ['поворотн', 'поворот'], ['протитуман', 'противотуман'],
  ['пичк', 'печк'], ['опалюв', 'отопит'], ['охолодж', 'охлажд'], ['вихлопн', 'выхлопн'], ['глушник', 'глушител'], ['патрубк', 'патрубок'],
  ['колодк', 'колодк'], ['багажник', 'багажник'], ['капот', 'капот'], ['запалюв', 'зажиган'], ['котушк', 'катушк'], ['датчик', 'датчик'],
  ['перемикач', 'переключат'], ['замок', 'замок'], ['ручк', 'ручк'], ['накладк', 'накладк'], ['решитк', 'решетк'], ['кронштейн', 'кронштейн'],
  ['шрус', 'шрус'], ['пиввис', 'полуос'], ['маточин', 'ступиц'], ['стойк', 'стойк'], ['стийк', 'стойк'], ['наконечн', 'наконечн'], ['тяг', 'тяг'],
  ['сальник', 'сальник'], ['прокладк', 'прокладк'], ['помп', 'помп'], ['термостат', 'термостат'], ['бачок', 'бачок'], ['омивач', 'омыват'],
  ['вентилятор', 'вентилятор'], ['диск', 'диск'], ['барабан', 'барабан'], ['супорт', 'суппорт'], ['шланг', 'шланг'], ['трос', 'трос'],
  ['фильтр', 'фильтр'], ['моторн', 'моторн'], ['масл', 'олив'], ['стекл', 'скло'], ['тормоз', 'гальм'], ['рычаг', 'важел'],
].map(([a, b]) => [fold(a), fold(b)])

/** All spellings a search word may appear in. */
function variants(term: string): string[] {
  // only the longest matching stem: "склоочисник" must not fall back to plain "скло" (glass)
  const hits = SYNONYMS.filter(([a]) => term.startsWith(a))
  const len = Math.max(0, ...hits.map(([a]) => a.length))
  const out = new Set([term])
  for (const [a, b] of hits) if (a.length === len) out.add(b + term.slice(a.length)).add(b)
  return [...out]
}

export function searchText(p: Product) {
  return fold([p.name.ua, p.article, p.code, ...p.compat.map(compatLabel)].join(' '))
}
const haystack = new Map(products.map((p) => [p.id, searchText(p)]))

export function query(q: Query): Product[] {
  const terms = (q.q ?? '').toLowerCase().split(/\s+/).map(fold).filter(Boolean).map(variants)
  const whole = fold(q.q ?? '')
  const list = products.filter((p) => {
    if (q.cat && p.cat !== q.cat) return false
    if (q.sub && p.sub !== q.sub) return false
    if (q.car && fit(p, q.car) === 'no') return false
    if (q.make && !p.compat.some((c) => c.make === q.make)) return false
    if (q.priceMin && p.price < q.priceMin) return false
    if (q.priceMax && p.price > q.priceMax) return false
    if (terms.length) {
      const h = haystack.get(p.id)!
      if (!terms.every((alts) => alts.some((t) => h.includes(t)))) return false
    }
    return true
  })
  const s = q.sort ?? 'relevance'
  // relevance: an exact article or code match first, then alphabetical
  const exact = (p: Product) => (whole && (fold(p.article) === whole || fold(p.code) === whole) ? 0 : 1)
  const byName = (a: Product, b: Product) => a.name.ua.localeCompare(b.name.ua, 'uk')
  return [...list].sort((a, b) =>
    s === 'price-asc' ? a.price - b.price : s === 'price-desc' ? b.price - a.price : s === 'name' ? byName(a, b) : exact(a) - exact(b) || byName(a, b),
  )
}

export function similar(p: Product, n = 8) {
  const shared = (x: Product) => x.compat.filter((c) => p.compat.some((d) => d.make === c.make && d.model === c.model)).length
  return products
    .filter((x) => x.id !== p.id && x.sub === p.sub)
    .map((x) => ({ x, s: shared(x) }))
    .sort((a, b) => b.s - a.s || a.x.price - b.x.price)
    .slice(0, n)
    .map(({ x }) => x)
}

export function countBy(list: Product[], key: (p: Product) => string) {
  const m = new Map<string, number>()
  for (const p of list) m.set(key(p), (m.get(key(p)) ?? 0) + 1)
  return m
}

export function formatPrice(price: number) {
  const n = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: price % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(price)
  return `${n} грн`
}
