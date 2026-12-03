/** Harborline simulation values. The comparison to period evidence lives in docs/historical-reference.md. */
export const movement = {
  tickRate:120, radius:.31, standingHeight:1.79, crouchHeight:1.16,
  standingEye:1.62, crouchEye:1.04, stepHeight:.23,
  acceleration:26, braking:38, reverseTraction:35, airAcceleration:4.2,
  gravity:17.5, jumpVelocity:5.9, crouchSpeed:.57, scopedSpeed:.62,
  eyeResponse:23, recoilRecovery:{vertical:8.2,horizontal:7.5},
} as const

export const defuseDefaults = {
  wins:13, half:12, freeze:15, buyWindow:30, regulation:105, fuse:40,
  plant:3, disarm:5, intermission:4, startingCash:800, winCash:3250,
  lossCash:[1400,1900,2400,2900], maxCash:16000, eliminationCash:300,
  armorCost:650, armorReduction:.32,
} as const

export const botTuning = {
  reaction:[.63,.475,.32], baseSpread:[.039,.026,.013],
  turnRate:[8,12,16], visionRange:43, memory:2.7, hearingRange:19,
} as const
