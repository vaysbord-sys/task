/* assets/vfx/sprites.js — V5:battle sprite hook for super VFX (docs/V5-supers.md §3.4 / §7).
 * The battle window draws every super with a procedural CSS/SVG effect. When a cut sprite exists, drop it here as
 * assets/vfx/<vfxId>.webp (e.g. fx_charge.webp, fx_dragon.webp — square, transparent, ~512 px) and list its id below;
 * the battle then shows the sprite instead of the stand-in. Ids not listed are never requested, so file:// play
 * logs no missing-image errors. */
window.BC = window.BC || {};
BC.VFX_SPRITES = [
  // 'fx_charge', 'fx_pierce', 'fx_volley', 'fx_wind', 'fx_drum', 'fx_stomp', 'fx_shieldwall', 'fx_incense',
  // 'fx_bullseye', 'fx_fate', 'fx_smoke', 'fx_cleave', 'fx_dragon', 'fx_thunder', 'fx_hunt'
];
