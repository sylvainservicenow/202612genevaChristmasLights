# M1 fallback (geographical map, first release)

Verbatim copies of the M1 sources. To restore M1, copy back:

- geneva-style.js  -> src/lux/map/
- geneva-geo.js    -> src/lux/map/
- geneva-map.js    -> src/lux/pages/home/components/
- page.js          -> src/lux/pages/home/
- geneva-config.js -> src/lux/constants/

then `pnpm build && pnpm run deploy`. Instance rollback contexts are listed in the delivery reports.
