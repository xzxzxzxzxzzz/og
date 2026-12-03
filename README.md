# Harborline

Harborline is an offline 3D tactical FPS for iPad and desktop browsers. Its original North Quay map links a bonded warehouse, customs dispatch, and an open loading yard. The project uses TypeScript, Three.js, Vite, original procedural materials, low-poly models, and synthesized Web Audio sounds.

## Version 0.3

Defuse adds offline 5v5 rounds on two North Quay sites. Use **Buy** or **B** for equipment, hold the objective button or **E** to plant or defuse, and use **Next teammate** or **F** to cycle spectators. Ranked-era rules that can be checked against dated sources, game-specific estimates, and the captures still needed are listed in the [historical reference](docs/historical-reference.md).

Match-only browser gesture suppression covers the play area. The menu and settings can still be enlarged. On touch devices, rotating to portrait or losing focus pauses the match and releases held input. Practice settings include moving targets, first-target depth, and unlimited ammunition. Optional rendering diagnostics are in **Settings → Graphics**.

## Version 0.2

North Quay has new loading aprons, wall and container details, baked directional shadows, and a route plan in the menu. Weapon inspection, staged reloads, articulated hands, and revised equipment complete the first-person presentation. Bots track last contact, fire in bursts, and seek safer respawns. Crouch and movement affect accuracy, and the crosshair can indicate movement spread.

The November 2020 update described clearer settings and a map with open lanes and short interior routes. The September 2020 map comparison images show readable shadows and materials in industrial and urban environments. These informed the settings layout and lighting on Harborline's original map. The Android archive confirms the 1.21-era builds. The supplied ranked video was accessible as a listing, so animation timings and weapon tuning were developed and tested within Harborline. [1.21.0 notes](https://criticalopsgame.com/news/patch-1-21-0-notes/) · [1.20.0 map comparisons](https://criticalopsgame.com/news/patch-1-20-0-notes/) · [Android archive](https://androidapks.com/critical-ops/com-criticalforceentertainment-criticalops/old/)

## Play

Open [the GitHub Pages project](https://xzxzxzxzxzzz.github.io/og/) after deployment finishes. Use a current Safari on iPad and turn the device to landscape. The first visit needs an internet connection. Once the service worker finishes caching the game, it can start offline from the same URL.

- **Team deathmatch** starts a timed Harbor versus Customs match. Kills award points and defeated operatives respawn. Bot count and match length take effect when a match starts.
- **Practice** gives you the same map with respawning targets. Switch your primary and sidearm in **Loadout**. Every loadout carries a knife.
- **Touch**. Move with the left joystick, swipe the right half to aim, and hold fire with another finger. Hold crouch for a smaller profile and a steadier shot. The scope button appears with the Overlook sniper rifle.
- **Keyboard and mouse**. Use WASD or arrows to move, mouse to aim and fire, Space to jump, C or Ctrl to crouch, R to reload, 1–3 or Q to switch, right-click or left Shift to scope, I to inspect the equipped weapon, Tab for scores and Esc to pause. Touch players can inspect by tapping the ammo readout. Mouse aim uses pointer lock where supported and click-drag elsewhere.
- **HUD editing**. Open **Settings → Controls → Edit HUD layout**, drag a control, and use the selected-size slider if needed. Changes save automatically in the current browser profile.

### iPad installation and refresh rate

1. Open the deployed HTTPS game in Safari.
2. Tap **Share → Add to Home Screen**, enable **Open as Web App** if Safari offers it, and tap **Add**.
3. Launch Harborline from the Home Screen and rotate to landscape. Use **Pause → Fullscreen** in a regular browser window when the browser offers the Fullscreen API.
4. On a ProMotion iPad, select **Settings → Graphics → Frame rate limit → 120 FPS**. In iPad settings, turn off **Accessibility → Motion → Limit Frame Rate** if present and turn off Low Power Mode during the test. Leave Dynamic resolution enabled and use the FPS counter to measure the game’s render rate. The cap follows `requestAnimationFrame` availability.

iPadOS controls window chrome, motion permissions, refresh rates and offline storage retention. Motion aiming requires permission on devices that expose orientation events. Safari can evict offline assets and settings, and separate browser profiles or installations can hold separate settings.

## Development

Use Node.js 24, as in the Pages workflow.

```sh
npm ci
npm test
npm run dev -- --host 0.0.0.0
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --base /og/
```

Run the production browser suite after building. It starts its own preview under `/og/` and shuts down the listener to test offline navigation. Set `GAME_URL` to use a running preview instead.

```sh
npx playwright install chromium
npm run test:browser
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use a system Chromium. Use `npx playwright install webkit` and `BROWSER=webkit` to check desktop WebKit. The Chromium suite uses its DevTools Protocol to inject independent touchscreen contacts. Screenshots are stored in `artifacts/`. The app targets Safari 16.4 and newer with WebGL 2. Automated desktop WebKit and mobile viewport emulation do not measure physical iPad performance.

## Merge and deploy

1. Push the release branch and open a pull request into `main`.
2. As repository owner, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Merge the pull request after the build check passes. A push to `main` runs **GitHub Pages**, which installs dependencies, runs the simulation tests, builds the site, uploads `dist`, and deploys through the `github-pages` environment.
4. If Pages was enabled after merging, open **Actions → GitHub Pages → Run workflow**, select `main`, and run it. Open the deployment URL shown by the successful deployment.

The Vite build uses relative URLs and the installable web app scopes its service worker to the deployment folder. The workflow uses GitHub’s built-in token with Pages and OIDC permissions in the deployment job. Game play requires no server, secrets, or third-party service at runtime.

## Architecture and next iteration

- `simulation.ts`, `physics.ts`, `hit-volume.ts`, `weapons.ts` and `navigation.ts` run fixed-step movement, hit registration, weapon timing and AI independently of the renderer and input system. A spatial grid accelerates world collisions and line-of-sight queries. A walkable navigation graph is precomputed, and bots stagger their decisions.
- `art.ts`, `environment.ts`, `models.ts`, `viewmodel.ts` and `render.ts` handle original geometry, textures, animation and lighting. The map uses spatial batches, actors share geometry per team, and effects share pooled instance buffers. Dynamic resolution uses a pixel budget and adapts against the refresh rate sampled from the idle menu.
- `input.ts`, `ui.ts`, `settings.ts` and `audio.ts` handle platform input, HUD, local configuration and sound. `network.ts` defines sequenced commands and snapshot transport contracts for a future authority. Replication, prediction/reconciliation, matchmaking and accounts are future work.

First follow-up should validate 60 and 120 FPS, frame pacing, thermal behavior, motion aiming and Home Screen installation on physical iPads. Competitive playtesting should then tune aim sensitivity, recoil, spawn selection and route balance. The Dispatch stairway and mezzanine are connected to the bot navigation graph. Testing on physical iPads is needed for sustained 60–120 FPS and thermal measurements.

Harborline is an independent game with original assets and an original map. It has no affiliation with Critical Ops.
