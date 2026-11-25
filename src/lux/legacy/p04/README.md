# P04 fallback (stable pins, new palette, first Christmas lighting)

Verbatim copies. To restore, copy back:

- geneva-style.js, geneva-geo.js, geneva-pins.js -> src/lux/map/
- geneva-map.js  -> src/lux/pages/home/components/
- page.js        -> src/lux/pages/home/
- geneva-config.js -> src/lux/constants/
- application.js -> src/lux/

then delete src/lux/map/geneva-jet.js and src/lux/map/geneva-sun.js, `pnpm build && pnpm run deploy`.
