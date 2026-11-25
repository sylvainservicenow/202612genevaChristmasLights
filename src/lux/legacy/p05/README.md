# P05 fallback (red particle fountain, expanded Christmas lighting, control-centre layout)

Known defects of this version (fixed in P06): continuous data-driven paint updates reloaded vector tiles
(black areas), the fountain used the wrong projection matrix (invisible), `nothing` inside class attributes
dropped classes (unstyled KPIs).

Restore: copy geneva-style.js, geneva-geo.js, geneva-jet.js, geneva-sun.js, geneva-pins.js -> src/lux/map/;
geneva-map.js -> src/lux/pages/home/components/; page.js -> src/lux/pages/home/; geneva-config.js -> src/lux/constants/;
then `pnpm build && pnpm run deploy`.
