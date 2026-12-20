// Small copies of product photos for cards, the cart and search:
// public/products/<name>.<ext> → public/products/thumb/<name>.webp (400 px, only when missing or outdated).
// Runs as part of `npm run catalog:import`; on its own: `npm run catalog:thumbs`.
import { readdirSync, existsSync, mkdirSync, statSync, unlinkSync } from 'node:fs'
import sharp from 'sharp'

export async function makeThumbs(dir = 'public/products') {
  if (!existsSync(dir)) return { made: 0, removed: 0 }
  const thumbDir = `${dir}/thumb`
  mkdirSync(thumbDir, { recursive: true })
  const photos = readdirSync(dir).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
  const wanted = new Set(photos.map((f) => f.replace(/\.[^.]+$/, '.webp')))
  let made = 0
  let removed = 0
  for (const f of photos) {
    const src = `${dir}/${f}`
    const out = `${thumbDir}/${f.replace(/\.[^.]+$/, '.webp')}`
    if (existsSync(out) && statSync(out).mtimeMs >= statSync(src).mtimeMs) continue
    await sharp(src).rotate().resize(400, 400, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toFile(out)
    made++
  }
  // thumbnails of photos that were deleted
  for (const f of readdirSync(thumbDir)) if (!wanted.has(f)) (unlinkSync(`${thumbDir}/${f}`), removed++)
  return { made, removed }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await makeThumbs()
  console.log(`thumbnails: ${r.made} made, ${r.removed} removed`)
}
