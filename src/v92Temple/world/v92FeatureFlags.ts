/**
 * Reversible Phase 3B runtime scene flags.
 * Restore temporarily hidden screen walls by switching flags back to `true`.
 * Original frozen masterplan datasets remain strictly untouched.
 */
export const V92_FEATURE_FLAGS = {
  /** #38 南山大照壁 (carved brick & stone spirit screen wall at Z=136) */
  showSouthScreenWall38: true,
  /** #02 天王殿 central shrine backdrop screen (carved frame between Maitreya and Skanda) */
  showTianwangShrineScreen02: true,
  /** #03 大雄宝殿 3× total volume & 3× main door expansion (zero road/building conflict envelope) */
  enableMainHall03ScaleUp: true,
};
