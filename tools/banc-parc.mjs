// Banc isolé. Lancer Vite côté client puis CHROME_BIN=… node tools/banc-parc.mjs dossier
import { chromium } from 'playwright';
import fs from 'node:fs';
const out = process.argv[2] || 'banc-parc';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const stats = {};
try {
  for (const detail of ['moyen', 'eleve'])
    for (const version of ['avant', 'apres']) {
      const page = await browser.newPage();
      const errors = [];
      page.on('console', (m) => {
        if (m.type() === 'error' && /THREE|shader|WebGL/i.test(m.text())) errors.push(m.text());
        else console.log(m.text().slice(0, 100));
      });
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto((process.env.VITE_URL || 'http://localhost:5173') + '/src/world/teteDor.js');
      await page.evaluate(
        async ([detail, version]) => {
          Date.now = () => 1797144550000;
          const T = await import('/@id/three');
          const city = await import('/src/world/cityReal.js');
          const { batirParc, marquerSerres } = await import('/src/world/teteDor.js');
          const { setMapScale } = await import('/src/world/mapScale.js');
          const { buildGreens } = await import('/src/world/greens.js');
          const { makeRand } = await import('/src/world/layout.js');
          const { updateInstanceLods } = await import('/src/render/instlod.js');
          // Même graine de textures pour chaque paire, au niveau de détail demandé.
          const { detail: settings } = await import('/src/render/detail.js');
          const { enhanceScene } = await import('/src/render/enhance.js');
          const { ColliderGrid } = await import('/src/world/grid.js');
          settings.level = detail;
          Math.random = makeRand(579);
          const data = await (await fetch('/lyon-osm.json')).json();
          if (data.scale !== 1) throw Error('Carte 1:1 requise');
          setMapScale(1, 1);
          const near = ({ p }) =>
            p.some(
              (x, i) =>
                !(i % 2) &&
                ((x > 780 && x < 2350 && p[i + 1] < -1300 && p[i + 1] > -3000) || Math.hypot(x, p[i + 1]) < 260),
            );
          for (const key of ['buildings', 'paths', 'roads']) data[key] = data[key].filter(near);
          const scene = new T.Scene(),
            camera = new T.PerspectiveCamera(59, 16 / 9, 0.2, 1400);
          const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
          r.setSize(704, 396);
          const mask = city.buildWaterMask(data.waterPolys, data.bound);
          const ctx = {
            detail,
            scene,
            camera,
            playerPos: () => camera.position,
            pois: [],
            shootables: [],
            colliders: new ColliderGrid(),
            taggables: [],
            updatables: [],
            waterMask: mask,
            terrainHeight: (x, z) => (mask.isWater(x, z) ? -5 : 0),
            worldBound: data.bound,
            env: { night: 0 },
          };
          const next = makeRand(7);
          let draws = 0;
          const rand = () => {
            draws++;
            return next();
          };
          const presents = version === 'apres' && marquerSerres(data);
          city.buildTerrainMesh(ctx, data.bound, data);
          city.buildWaterSurfaces(ctx, data.waterPolys);
          const old = scene.children.length;
          city.buildOsmBuildings(ctx, data, rand, true);
          const drawsBatiments = draws;
          // Garder uniquement le bâti statique, sans les groupes des bars animés.
          for (const obj of scene.children.slice(old)) if (obj.isGroup) scene.remove(obj);
          city.buildOsmRoads(ctx, data, true);
          buildGreens(ctx, data, { onRoad: city.makeRoadTest(data.roads, 1) });
          ctx.extraTreeSpots = ctx.extraTreeSpots?.filter(([x, z]) => near({ p: [x, z] }));
          city.buildGreenery(ctx, data, rand, true);
          if (presents) batirParc(ctx, data, presents, -1.6);
          if (detail === 'eleve') enhanceScene(scene, r.capabilities.getMaxAnisotropy());
          // Limiter la grille du sol aux deux secteurs photographiés.
          const terrain = ctx.terrainMesh.geometry,
            indices = [],
            pos = terrain.attributes.position;
          for (let i = 0; i < terrain.index.count; i += 3) {
            const j = terrain.index.getX(i),
              x = pos.getX(j),
              z = pos.getZ(j);
            if (Math.hypot(x - 1500, z + 2220) < 1250 || Math.hypot(x, z) < 550)
              indices.push(j, terrain.index.getX(i + 1), terrain.index.getX(i + 2));
          }
          terrain.setIndex(indices);
          const sun = new T.DirectionalLight(0xffefd7, 2);
          sun.castShadow = true;
          Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 480 });
          sun.shadow.mapSize.set(1024, 1024);
          sun.shadow.normalBias = 0.1;
          const sky = new T.HemisphereLight(0xdceaff, 0xe5ca9e, 1.8);
          scene.add(sun, sun.target, sky);
          r.shadowMap.enabled = true;
          ctx.terrainMesh.receiveShadow = true;
          const views = {
            porte: [1045, 3, -2156, 1076, 4.7, -2159],
            serre: [1735, 5, -1728, 1772, 8, -1698],
            recul: [1612, 29, -1818, 1772, 9, -1698],
            ile: [1392, 6, -2538, 1517, 3, -2512],
            barques: [1258, 3, -2271, 1266, 0.3, -2263],
            lac: [1410, 376, -2150, 1510, 0, -2530],
            bellecour: [-150, 4, 70, 0, 4, 0],
          };
          // Compteur de la revue #31, matériau additif en tampon flottant, sans profondeur.
          function fragments() {
            const w = 480,
              h = 270;
            const rt = new T.WebGLRenderTarget(w, h, { type: T.FloatType });
            const S = new T.Scene(),
              mat = new T.ShaderMaterial({
                transparent: true,
                blending: T.AdditiveBlending,
                depthTest: false,
                depthWrite: false,
                fragmentShader: 'void main(){gl_FragColor=vec4(1.,0.,0.,1.);}',
              });
            scene.traverseVisible((o) => {
              if (o.userData.vitrageParc) S.add(new T.Mesh(o.geometry, mat));
            });
            const buf = new Float32Array(w * h * 4);
            r.setRenderTarget(rt);
            r.setClearColor(0, 0);
            r.clear();
            r.render(S, camera);
            r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
            r.setRenderTarget(null);
            rt.dispose();
            mat.dispose();
            let sum = 0,
              max = 0,
              cov = 0;
            for (let i = 0; i < buf.length; i += 4) {
              sum += buf[i];
              max = Math.max(max, buf[i]);
              cov += Number(buf[i] > 0);
            }
            return { fpp: +(sum / (w * h)).toFixed(5), max, coverage: +(cov / (w * h)).toFixed(5) };
          }
          window.capture = (name, night) => {
            const [x, y, z, tx, ty, tz] = views[name];
            camera.position.set(x, y, z);
            camera.lookAt(tx, ty, tz);
            sun.position.set(tx - 75, ty + 149, tz - 62);
            sun.target.position.set(tx, ty, tz);
            sun.intensity = night ? 0.36 : 2.05;
            sky.intensity = night ? 0.42 : 1.75;
            sky.color.setHex(night ? 0x8db7ff : 0xe6f3ff);
            scene.background = new T.Color(night ? 0x132344 : 0xb1d1e4);
            scene.fog = new T.FogExp2(scene.background, 0.0011);
            ctx.env.night = night;
            ctx.updatables.forEach((f) => f(0.05));
            updateInstanceLods(1, camera.position);
            let callsParc = 0,
              trisParc = 0;
            const direct = r.renderBufferDirect;
            r.renderBufferDirect = function (cam, s, geo, mat, o) {
              const info = r.info.render,
                c = info.calls,
                t = info.triangles;
              direct.apply(this, arguments);
              if (o.userData.teteDor || o.parent?.userData.teteDor) {
                callsParc += info.calls - c;
                trisParc += info.triangles - t;
              }
            };
            r.info.autoReset = false;
            r.info.reset();
            r.render(scene, camera);
            r.renderBufferDirect = direct;
            const { calls, triangles } = r.info.render;
            const photo = r.domElement.toDataURL('image/jpeg', 0.88).split(',')[1];
            return { draws, drawsBatiments, calls, triangles, callsParc, trisParc, photo, ...fragments() };
          };
        },
        [detail, version],
      );
      for (const heure of ['jour', 'nuit'])
        for (const name of ['porte', 'serre', 'recul', 'ile', 'barques', 'lac', 'bellecour']) {
          const key = [detail, heure, name, version].join('-');
          const { photo, ...metrics } = await page.evaluate(
            ([n, h]) => window.capture(n, h),
            [name, Number(heure === 'nuit')],
          );
          if (errors.length) throw Error(errors.join('\n'));
          if (version === 'apres') {
            const before = stats[[detail, heure, name, 'avant'].join('-')];
            if (metrics.draws !== before.draws || metrics.drawsBatiments !== before.drawsBatiments)
              throw Error('Séquence aléatoire décalée dans ' + key);
            if (
              name === 'bellecour' &&
              (metrics.callsParc || metrics.calls > before.calls || metrics.triangles > before.triangles)
            )
              throw Error('Surcoût à Bellecour dans ' + key);
            if (
              detail === 'moyen' &&
              (metrics.calls - before.calls > 10 || metrics.triangles - before.triangles > 80000)
            )
              throw Error('Budget dépassé dans ' + key);
            if (name === 'serre' && !metrics.fpp) throw Error('Vitrage absent dans ' + key);
          }
          stats[key] = metrics;
          fs.writeFileSync(out + '/' + key + '.jpg', Buffer.from(photo, 'base64'));
          fs.writeFileSync(out + '/stats.json', JSON.stringify(stats, null, 2));
          console.log(key, metrics.calls, metrics.triangles, metrics.fpp);
        }
      await page.close();
    }
} finally {
  await browser.close();
}
