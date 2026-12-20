// Smaller copies of the section illustrations in public/media:
//   <name>-sm.webp (200 px wide) for icons in filters and menus,
//   <name>-md.webp (800 px wide) for home-page tiles on phones and normal screens.
// Run after replacing an illustration: npx tsx scripts/make-media-sizes.ts
import { readdirSync } from 'node:fs'
import sharp from 'sharp'

const dir = 'public/media'
for (const f of readdirSync(dir).filter((f) => /^(cat|p)-[a-z-]+\.webp$/.test(f) && !/-(sm|md)\.webp$/.test(f))) {
  const base = `${dir}/${f.replace(/\.webp$/, '')}`
  await sharp(`${dir}/${f}`).resize({ width: 200 }).webp({ quality: 74 }).toFile(`${base}-sm.webp`)
  if (f.startsWith('cat-')) await sharp(`${dir}/${f}`).resize({ width: 800 }).webp({ quality: 74 }).toFile(`${base}-md.webp`)
}
console.log('done')
