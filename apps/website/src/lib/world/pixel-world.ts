import type * as ThreeTypes from "three";
import { drawMascotFrame } from "../mascot/sprite.js";

export type WorldScene = "message" | "plugin" | "release";

export interface WorldController {
    setScene(scene: WorldScene): void;
    destroy(): void;
}

const scenePositions: Record<WorldScene, [number, number, number]> = {
    message: [-5, 2, -2],
    plugin: [0, 2, 0],
    release: [5, 2, 3],
};

export async function initPixelWorld(root: HTMLElement): Promise<WorldController> {
    const canvas = root.querySelector<HTMLCanvasElement>("[data-world-canvas]");
    const stage = root.querySelector<HTMLElement>("[data-world-stage]");
    const modeLabel = root.querySelector<HTMLElement>("[data-world-mode]");
    if (!canvas || !stage) throw new Error("World canvas is missing");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) {
        root.dataset.mode = "static";
        if (modeLabel) modeLabel.textContent = "Static scene · reduced motion";
        return { setScene: () => undefined, destroy: () => undefined };
    }

    const {
        AmbientLight,
        BoxGeometry,
        BufferAttribute,
        BufferGeometry,
        CanvasTexture,
        Color,
        ConeGeometry,
        CylinderGeometry,
        DirectionalLight,
        Fog,
        Group,
        Mesh,
        MeshStandardMaterial,
        NearestFilter,
        OrthographicCamera,
        PointLight,
        Points,
        PointsMaterial,
        Raycaster,
        Scene,
        Sprite,
        SpriteMaterial,
        SRGBColorSpace,
        Vector2,
        WebGLRenderer,
    } = await import("three");
    const THREE = {
        AmbientLight,
        BoxGeometry,
        BufferAttribute,
        BufferGeometry,
        CanvasTexture,
        Color,
        ConeGeometry,
        CylinderGeometry,
        DirectionalLight,
        Fog,
        Group,
        Mesh,
        MeshStandardMaterial,
        NearestFilter,
        OrthographicCamera,
        PointLight,
        Points,
        PointsMaterial,
        Raycaster,
        Scene,
        Sprite,
        SpriteMaterial,
        SRGBColorSpace,
        Vector2,
        WebGLRenderer,
    };
    let renderer: ThreeTypes.WebGLRenderer;
    try {
        renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: false,
            alpha: false,
            powerPreference: "low-power",
        });
    } catch {
        root.dataset.mode = "static";
        if (modeLabel) modeLabel.textContent = "Static scene · WebGL unavailable";
        return { setScene: () => undefined, destroy: () => undefined };
    }

    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b0f17");
    scene.fog = new THREE.Fog("#0b0f17", 20, 52);
    const camera = new THREE.OrthographicCamera(-20, 20, 14, -14, 0.1, 100);
    camera.position.set(18, 16, 20);
    camera.lookAt(0, 0, 0);

    const ambient = new THREE.AmbientLight("#91a2b8", 1.5);
    scene.add(ambient);
    const sun = new THREE.DirectionalLight("#f4ebd8", 2.4);
    sun.position.set(-10, 18, 12);
    scene.add(sun);
    const activeLight = new THREE.PointLight("#64d8ff", 12, 16, 2);
    activeLight.position.set(...scenePositions.message);
    scene.add(activeLight);

    const world = new THREE.Group();
    scene.add(world);
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const geometries = new Set<ThreeTypes.BufferGeometry>([unitBox]);
    const materials = new Set<ThreeTypes.Material>();
    const textures = new Set<ThreeTypes.Texture>();
    const materialCache = new Map<string, ThreeTypes.MeshStandardMaterial>();
    const interactive: ThreeTypes.Object3D[] = [];
    const groups: Record<WorldScene, ThreeTypes.Group> = {
        message: new THREE.Group(),
        plugin: new THREE.Group(),
        release: new THREE.Group(),
    };

    const material = (color: string, emissive = "#000000") => {
        const key = `${color}:${emissive}`;
        const cached = materialCache.get(key);
        if (cached) return cached;
        const created = new THREE.MeshStandardMaterial({
            color,
            emissive,
            roughness: 0.88,
            metalness: 0.05,
        });
        materialCache.set(key, created);
        materials.add(created);
        return created;
    };

    const box = (
        parent: ThreeTypes.Object3D,
        size: [number, number, number],
        position: [number, number, number],
        color: string,
        emissive?: string
    ) => {
        const mesh = new THREE.Mesh(unitBox, material(color, emissive));
        mesh.scale.set(...size);
        mesh.position.set(...position);
        parent.add(mesh);
        return mesh;
    };

    box(world, [30, 0.5, 26], [0, -1.4, 0], "#075f7f");
    for (let z = -2; z <= 2; z += 1) {
        for (let x = -2; x <= 2; x += 1) {
            if ((x === 2 && z === -2) || (x === -2 && z === 2)) continue;
            const altitude = (x + z) % 3 === 0 ? 0.35 : 0;
            box(
                world,
                [3.8, 0.55, 3.8],
                [x * 4, -0.55 + altitude, z * 4],
                (x + z) % 2 === 0 ? "#1d2d42" : "#162234"
            );
            box(world, [3.8, 0.08, 0.12], [x * 4, -0.24 + altitude, z * 4 - 1.85], "#38506b");
        }
    }
    for (let index = 0; index < 7; index += 1) {
        box(
            world,
            [1.1, 0.12, 1.1],
            [-7 + index * 2.1, 0.02, 5 - index * 1.25],
            index % 2 === 0 ? "#64d8ff" : "#f4ebd8",
            "#173c50"
        );
    }

    const addTree = (x: number, z: number, scale = 1) => {
        box(world, [0.55 * scale, 2.4 * scale, 0.55 * scale], [x, 0.7 * scale, z], "#7b4650");
        box(world, [2.2 * scale, 1.5 * scale, 2.2 * scale], [x, 2.1 * scale, z], "#147a52");
        box(world, [1.5 * scale, 1.2 * scale, 1.5 * scale], [x, 3.2 * scale, z], "#5ee0a0");
    };
    addTree(-9, -5, 0.9);
    addTree(8, -5, 1.1);
    addTree(-8, 6, 0.75);
    addTree(9, 7, 0.85);

    groups.message.position.set(-5, 0, -2);
    box(groups.message, [1.1, 4.5, 1.1], [-2, 1.7, 0], "#38506b");
    box(groups.message, [1.1, 4.5, 1.1], [2, 1.7, 0], "#38506b");
    box(groups.message, [5.2, 0.8, 1.2], [0, 4, 0], "#f4ebd8");
    box(groups.message, [3.2, 0.25, 1.3], [0, 4, 0], "#ffc857", "#8a5200");
    box(groups.message, [1.2, 1.2, 0.4], [0, 2.2, 0.7], "#64d8ff", "#075f7f");
    groups.message.traverse((object) => {
        object.userData.scene = "message";
    });
    world.add(groups.message);
    interactive.push(groups.message);

    groups.plugin.position.set(0, 0, 0);
    box(groups.plugin, [4.2, 0.8, 4.2], [0, 0.1, 0], "#080d14");
    box(groups.plugin, [3.4, 1.1, 3.4], [0, 1, 0], "#1d2d42");
    box(groups.plugin, [2.7, 1.1, 2.7], [0, 2.1, 0], "#147a52");
    box(groups.plugin, [1.8, 1.1, 1.8], [0, 3.2, 0], "#5ee0a0", "#147a52");
    for (let index = 0; index < 4; index += 1) {
        box(
            groups.plugin,
            [0.45, 0.45, 0.45],
            [-2.4 + index * 1.6, 1.1, 2.1],
            index % 2 === 0 ? "#64d8ff" : "#ffc857",
            "#173c50"
        );
    }
    groups.plugin.traverse((object) => {
        object.userData.scene = "plugin";
    });
    world.add(groups.plugin);
    interactive.push(groups.plugin);

    groups.release.position.set(5, 0, 3);
    const rocketGeometry = new THREE.CylinderGeometry(0.8, 1.1, 3.4, 6);
    const noseGeometry = new THREE.ConeGeometry(0.82, 1.8, 4);
    geometries.add(rocketGeometry);
    geometries.add(noseGeometry);
    const rocket = new THREE.Mesh(rocketGeometry, material("#f4ebd8"));
    rocket.position.y = 2.2;
    groups.release.add(rocket);
    const nose = new THREE.Mesh(noseGeometry, material("#ff7b72"));
    nose.position.y = 4.8;
    nose.rotation.y = Math.PI / 4;
    groups.release.add(nose);
    box(groups.release, [0.5, 1.8, 1.8], [-1.1, 1.2, 0], "#38506b");
    box(groups.release, [0.5, 1.8, 1.8], [1.1, 1.2, 0], "#38506b");
    box(groups.release, [0.8, 0.8, 0.8], [0, 2.4, 0.85], "#64d8ff", "#075f7f");
    const flame = box(groups.release, [0.8, 1.8, 0.8], [0, -0.2, 0], "#ffc857", "#ffc857");
    groups.release.traverse((object) => {
        object.userData.scene = "release";
    });
    world.add(groups.release);
    interactive.push(groups.release);

    // City windows use a dedicated material so themes can switch the lights.
    const windowMaterial = new THREE.MeshStandardMaterial({
        color: "#ffc857",
        emissive: "#000000",
        emissiveIntensity: 1,
    });
    materials.add(windowMaterial);

    // Small voxel city around the signal routes, matching the header skyline.
    const city = new THREE.Group();
    const houseSpecs: Array<[number, number, number, number]> = [
        [-9.5, 0, -6, 1.6],
        [-7.2, 0, -7.4, 2.2],
        [-11.6, 0, -7.8, 1.2],
        [8.6, 0, -6.4, 1.8],
        [10.8, 0, -7.6, 2.4],
        [7.2, 0, -8.6, 1.3],
        [-4.6, 0, -9.4, 1.5],
        [4.2, 0, -10, 1.7],
    ];
    houseSpecs.forEach(([hx, , hz, size], index) => {
        const height = size * 1.4;
        box(city, [size, height, size], [hx, height / 2, hz], index % 2 === 0 ? "#2b2140" : "#33244a");
        const roof = box(
            city,
            [size * 1.25, size * 0.55, size * 1.25],
            [hx, height + size * 0.27, hz],
            index % 2 === 0 ? "#5a3a6a" : "#6a4560"
        );
        roof.rotation.y = Math.PI / 4;
        const windowMesh = new THREE.Mesh(unitBox, windowMaterial);
        windowMesh.scale.set(size * 0.3, size * 0.3, 0.1);
        windowMesh.position.set(hx, height * 0.55, hz + size / 2 + 0.06);
        city.add(windowMesh);
    });
    world.add(city);


    // Weather systems: snow drifts slowly, rain streaks fast. Themes toggle them.
    const makeWeather = (count: number, color: string, size: number) => {
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
            positions[i * 3] = (Math.random() - 0.5) * 34;
            positions[i * 3 + 1] = Math.random() * 18;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 26;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const weatherMaterial = new THREE.PointsMaterial({
            color,
            size,
            sizeAttenuation: true,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
        });
        const points = new THREE.Points(geometry, weatherMaterial);
        points.visible = false;
        geometries.add(geometry);
        materials.add(weatherMaterial);
        scene.add(points);
        return { points, geometry, count };
    };
    const snow = makeWeather(420, "#ffffff", 0.14);
    const rain = makeWeather(520, "#9cc8ec", 0.07);

    const NIGHT_THEMES = new Set([
        "night",
        "dark",
        "evening",
        "sunset",
        "autumn-night",
        "rain",
        "medieval",
    ]);

    const applyTheme = (theme: string) => {
        const night = NIGHT_THEMES.has(theme);
        windowMaterial.emissive.set(night ? "#ffc857" : "#000000");
        windowMaterial.emissiveIntensity = night ? 1.6 : 1;
        windowMaterial.color.set(night ? "#ffc857" : "#141c28");
        snow.points.visible = theme === "snow";
        rain.points.visible = theme === "rain";
        sun.intensity = night ? 0.7 : 2.1 + Math.sin(performance.now() / 1800) * 0.35;
        root.dataset.weather = theme === "snow" ? "snow" : theme === "rain" ? "rain" : "clear";
    };
    applyTheme(document.documentElement.dataset.theme ?? "night");
    const onTheme = (event: Event) => {
        const theme = (event as CustomEvent<{ theme?: string }>).detail?.theme;
        if (theme) applyTheme(theme);
    };
    window.addEventListener("liora:theme", onTheme);

    for (let index = 0; index < 6; index += 1) {
        box(world, [0.18, 4.5, 0.18], [-8 + index * 0.55, 1.7, 1.5], "#91a2b8");
    }
    for (let index = 0; index < 7; index += 1) {
        box(world, [3.1, 0.16, 0.18], [-6.65, -0.2 + index * 0.65, 1.5], "#91a2b8");
    }

    const particleCount = 48;
    const particlePositions = new Float32Array(particleCount * 3);
    for (let index = 0; index < particleCount; index += 1) {
        particlePositions[index * 3] = ((index * 17) % 29) - 14;
        particlePositions[index * 3 + 1] = ((index * 11) % 15) + 1;
        particlePositions[index * 3 + 2] = ((index * 13) % 23) - 11;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const particleMaterial = new THREE.PointsMaterial({
        color: "#f4ebd8",
        size: 0.09,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.65,
    });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    geometries.add(particleGeometry);
    materials.add(particleMaterial);
    scene.add(particles);

    let sprite: ThreeTypes.Sprite | null = null;
    let spriteFrame = 0;
    let spriteTexture: ThreeTypes.CanvasTexture | null = null;
    const spriteCanvas = document.createElement("canvas");
    spriteCanvas.width = 16;
    spriteCanvas.height = 16;
    const spriteContext = spriteCanvas.getContext("2d");
    if (spriteContext) {
        spriteContext.imageSmoothingEnabled = false;
        drawMascotFrame(spriteContext, "idle", 0, 16);
        spriteTexture = new THREE.CanvasTexture(spriteCanvas);
        spriteTexture.magFilter = THREE.NearestFilter;
        spriteTexture.minFilter = THREE.NearestFilter;
        spriteTexture.generateMipmaps = false;
        spriteTexture.colorSpace = THREE.SRGBColorSpace;
        textures.add(spriteTexture);
        const spriteMaterial = new THREE.SpriteMaterial({
            map: spriteTexture,
            transparent: true,
            depthWrite: false,
        });
        materials.add(spriteMaterial);
        sprite = new THREE.Sprite(spriteMaterial);
        sprite.scale.set(3.2, 3.2, 1);
        sprite.position.set(-1.5, 2.2, 5);
        scene.add(sprite);
    }

    const updateSprite = () => {
        if (!spriteContext || !spriteTexture) return;
        drawMascotFrame(spriteContext, "idle", spriteFrame, 16);
        spriteTexture.needsUpdate = true;
    };
    updateSprite();

    let activeScene: WorldScene = "message";
    let running = false;
    let inView = true;
    let destroyed = false;
    let frame = 0;
    let lastFrame = 0;
    let lastSprite = 0;
    let scrollFrame = 0;
    let pointerFrame = 0;
    let progress = 0;
    let pointerX = 0;
    let pointerY = 0;
    let resizeObserver: ResizeObserver | null = null;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const setScene = (next: WorldScene) => {
        activeScene = next;
        root.dataset.scene = next;
        activeLight.position.set(...scenePositions[next]);
        activeLight.color.set(
            next === "message" ? "#64d8ff" : next === "plugin" ? "#5ee0a0" : "#ffc857"
        );
        Object.entries(groups).forEach(([name, group]) => {
            const active = name === next;
            group.scale.setScalar(active ? 1.08 : 0.94);
        });
        root.dispatchEvent(
            new CustomEvent("liora:world-scene", { bubbles: true, detail: { scene: next } })
        );
    };

    const resize = () => {
        const rect = stage.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0.55, rect.width / 900));
        const renderScale = rect.width < 700 ? 0.65 : 0.8;
        const widthPx = Math.max(280, Math.floor(rect.width * renderScale));
        const heightPx = Math.max(240, Math.floor(rect.height * renderScale));
        renderer.setSize(widthPx, heightPx, false);
        const aspect = widthPx / heightPx;
        const view = 15 / ratio;
        camera.left = -view * aspect;
        camera.right = view * aspect;
        camera.top = view;
        camera.bottom = -view;
        camera.updateProjectionMatrix();
    };

    const stop = () => {
        running = false;
        root.dataset.running = "false";
        if (frame) window.cancelAnimationFrame(frame);
        frame = 0;
    };

    const animate = (time: number) => {
        if (!running || destroyed) return;
        frame = window.requestAnimationFrame(animate);
        const interval = stage.clientWidth < 700 ? 1000 / 30 : 1000 / 45;
        if (time - lastFrame < interval) return;
        const delta = Math.min(0.1, (time - lastFrame) / 1000 || 0.016);
        lastFrame = time;
        const ease = 1 - Math.pow(0.002, delta);
        const targetX = 18 + progress * 7 + pointerX * 1.4;
        const targetY = 16 - progress * 5 + pointerY * 0.8;
        const targetZ = 20 - progress * 3;
        camera.position.x += (targetX - camera.position.x) * ease;
        camera.position.y += (targetY - camera.position.y) * ease;
        camera.position.z += (targetZ - camera.position.z) * ease;
        camera.lookAt(progress * 3, 0, progress * -2);
        sun.position.x = -10 + progress * 18;
        sun.intensity = 2.1 + Math.sin(time / 1800) * 0.35;
        activeLight.intensity = 10 + Math.sin(time / 240) * 2;
        Object.entries(groups).forEach(([name, group], index) => {
            const target = name === activeScene ? 1.08 : 0.94;
            const scale = group.scale.x + (target - group.scale.x) * ease;
            group.scale.setScalar(scale);
            group.position.y = name === activeScene ? Math.sin(time / 420 + index) * 0.16 : 0;
        });
        flame.scale.y = 1.2 + Math.sin(time / 90) * 0.45;
        if (sprite) sprite.position.y = 2.2 + Math.sin(time / 420) * 0.25;
        const positions = particleGeometry.getAttribute("position") as ThreeTypes.BufferAttribute;
        for (let index = 0; index < particleCount; index += 1) {
            let y = positions.getY(index) + delta * (0.25 + (index % 4) * 0.08);
            if (y > 17) y = 1;
            positions.setY(index, y);
        }
        positions.needsUpdate = true;
        const stepWeather = (system: typeof snow, speed: number, sway: number) => {
            if (!system.points.visible) return;
            const wp = system.geometry.getAttribute("position") as ThreeTypes.BufferAttribute;
            for (let i = 0; i < system.count; i += 1) {
                let wy = wp.getY(i) - delta * speed;
                let wx = wp.getX(i) + Math.sin(time / 900 + i) * delta * sway;
                if (wy < 0) {
                    wy = 18;
                    wx = (Math.random() - 0.5) * 34;
                }
                wp.setX(i, wx);
                wp.setY(i, wy);
            }
            wp.needsUpdate = true;
        };
        stepWeather(snow, 1.1, 0.5);
        stepWeather(rain, 14, 1.6);
        if (time - lastSprite > 500) {
            spriteFrame += 1;
            lastSprite = time;
            updateSprite();
        }
        renderer.render(scene, camera);
    };

    const start = () => {
        if (running || destroyed || !inView || document.hidden || motion.matches) return;
        running = true;
        root.dataset.running = "true";
        lastFrame = performance.now();
        frame = window.requestAnimationFrame(animate);
    };

    const onScroll = () => {
        if (scrollFrame) return;
        scrollFrame = window.requestAnimationFrame(() => {
            scrollFrame = 0;
            const rect = root.getBoundingClientRect();
            progress = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height * 1.4)));
            root.style.setProperty("--world-shift", `${progress * 42}px`);
            root.style.setProperty("--world-shift-near", `${progress * 76}px`);
            root.style.setProperty("--world-shift-far", `${progress * 18}px`);
        });
    };

    const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        if (pointerFrame) return;
        pointerFrame = window.requestAnimationFrame(() => {
            pointerFrame = 0;
            const rect = stage.getBoundingClientRect();
            pointerX = Math.max(
                -1,
                Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1)
            );
            pointerY = Math.max(
                -1,
                Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1)
            );
            root.style.setProperty("--world-pointer-x", `${pointerX * 8}px`);
        });
    };

    const onClick = (event: MouseEvent) => {
        const rect = canvas.getBoundingClientRect();
        pointer.set(
            ((event.clientX - rect.left) / rect.width) * 2 - 1,
            -((event.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(interactive, true)[0];
        let object: ThreeTypes.Object3D | null = hit?.object ?? null;
        while (object) {
            const value = object.userData.scene as WorldScene | undefined;
            if (value) {
                setScene(value);
                return;
            }
            object = object.parent;
        }
    };

    const onVisibility = () => {
        if (document.hidden) stop();
        else start();
    };

    const onMotion = () => {
        if (motion.matches) {
            stop();
            root.dataset.mode = "static";
            if (modeLabel) modeLabel.textContent = "Static scene · reduced motion";
        } else {
            root.dataset.mode = "webgl";
            if (modeLabel) modeLabel.textContent = "Live WebGL scene";
            resize();
            start();
        }
    };

    const onContextLost = (event: Event) => {
        event.preventDefault();
        stop();
        root.dataset.mode = "static";
        if (modeLabel) modeLabel.textContent = "Static scene · graphics context lost";
    };

    const observer = new IntersectionObserver(
        (entries) => {
            inView = entries.some((entry) => entry.isIntersecting);
            if (inView) start();
            else stop();
        },
        { threshold: 0.05 }
    );
    observer.observe(stage);
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    window.addEventListener("scroll", onScroll, { passive: true });
    stage.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("click", onClick);
    document.addEventListener("visibilitychange", onVisibility);
    motion.addEventListener("change", onMotion);
    canvas.addEventListener("webglcontextlost", onContextLost);
    onScroll();
    setScene(activeScene);
    onMotion();

    return {
        setScene,
        destroy: () => {
            if (destroyed) return;
            destroyed = true;
            stop();
            observer.disconnect();
            resizeObserver?.disconnect();
            if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
            if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("liora:theme", onTheme);
            stage.removeEventListener("pointermove", onPointerMove);
            canvas.removeEventListener("click", onClick);
            document.removeEventListener("visibilitychange", onVisibility);
            motion.removeEventListener("change", onMotion);
            canvas.removeEventListener("webglcontextlost", onContextLost);
            scene.traverse((object) => {
                if (
                    object instanceof THREE.Mesh ||
                    object instanceof THREE.Points ||
                    object instanceof THREE.Sprite
                ) {
                    const objectMaterial = object.material;
                    if (Array.isArray(objectMaterial))
                        objectMaterial.forEach((item) => item.dispose());
                    else objectMaterial.dispose();
                }
            });
            geometries.forEach((geometry) => geometry.dispose());
            materials.forEach((item) => item.dispose());
            textures.forEach((texture) => texture.dispose());
            renderer.dispose();
            renderer.forceContextLoss();
            root.dataset.running = "false";
            root.dataset.mode = "static";
            sprite = null;
            spriteTexture = null;
        },
    };
}
