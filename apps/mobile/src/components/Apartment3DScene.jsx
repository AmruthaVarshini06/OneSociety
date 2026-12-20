import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    Animated,
    AppState,
    Easing,
    Image,
    Platform,
    StyleSheet,
    View,
    useWindowDimensions,
} from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import TranslatedText from './TranslatedText';

const BUILDING_PHOTO_DESKTOP = require('../../assets/welcome-building.jpg');
const BUILDING_PHOTO_MOBILE = require('../../assets/welcome-building-mobile.jpg');

const PHOTO_ASPECT = 1472 / 696;

const VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
    vUv = (aPosition + 1.0) * 0.5;
    vUv.y = 1.0 - vUv.y;
    gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

// Multi-plane 3D depth parallax + animated waterfront ripples + warm window/lobby bloom + facade glass sheen
const FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uTexture;
uniform float uTime;
uniform vec2 uParallax;
uniform vec2 uResolution;
uniform vec2 uTexSize;
uniform float uReducedMotion;
uniform float uIsCompact;
uniform float uDesktopAnchorX;
varying vec2 vUv;

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

void main() {
    float canvasAspect = uResolution.x / max(1.0, uResolution.y);
    float texAspect = uTexSize.x / max(1.0, uTexSize.y);
    vec2 coverScale = vec2(1.0);
    if (canvasAspect > texAspect) {
        coverScale.y = texAspect / canvasAspect;
    } else {
        coverScale.x = canvasAspect / texAspect;
    }

    // Desktop shifts tower right of center (around screen x = 0.60) so left hero card sits over dusk river/sky.
    // Portrait mobile frames tower cleanly centered with twilight margins on both sides matching third reference image.
    float targetXSpan = 0.44;
    float portraitAdjust = (uIsCompact > 0.5 && canvasAspect < 1.0)
        ? (targetXSpan / max(0.16, coverScale.x))
        : 0.92;
    vec2 screenAnchor = uIsCompact > 0.5 ? vec2(0.50, 0.36) : vec2(uDesktopAnchorX, 0.50);
    vec2 baseUv = (vUv - screenAnchor) * coverScale * portraitAdjust + vec2(0.495, 0.485);

    float skyFade = 1.0 - smoothstep(-0.02, 0.09, baseUv.y);
    float waterExtMask = smoothstep(0.92, 1.03, baseUv.y);

    vec2 sampleBase = baseUv;
    if (sampleBase.y > 0.98) {
        sampleBase.y = 0.98 - (sampleBase.y - 0.98) * 0.65;
    }

    // Procedural depth masks for central tower, illuminated promenade/lobby, and waterfront
    float towerX = smoothstep(0.32, 0.365, sampleBase.x) * (1.0 - smoothstep(0.625, 0.67, sampleBase.x));
    float towerY = 1.0 - smoothstep(0.84, 0.88, sampleBase.y);
    float towerMask = towerX * towerY * (1.0 - skyFade);

    float podiumX = smoothstep(0.15, 0.19, sampleBase.x) * (1.0 - smoothstep(0.75, 0.79, sampleBase.x));
    float podiumY = smoothstep(0.71, 0.76, sampleBase.y) * (1.0 - smoothstep(0.87, 0.91, sampleBase.y));
    float podiumMask = podiumX * podiumY;

    float waterMask = max(smoothstep(0.855, 0.89, sampleBase.y), waterExtMask);
    float depth = mix(0.08, 0.58, podiumMask);
    depth = max(depth, mix(0.08, 1.0, towerMask));
    depth = mix(depth, 0.45 + max(0.0, sampleBase.y - 0.855) * 3.0, waterMask);

    float parallaxStrength = mix(0.032, 0.022, uIsCompact);
    vec2 parallaxOffset = uParallax * (depth - 0.45) * parallaxStrength;
    vec2 uv = sampleBase - parallaxOffset;

    if (waterMask > 0.01 && uReducedMotion < 0.5) {
        float wPhase1 = sin(uv.y * 105.0 - uTime * 2.4 + uv.x * 16.0);
        float wPhase2 = cos(uv.y * 64.0 + uTime * 1.8 - uv.x * 24.0);
        float rippleAmp = 0.0034 * waterMask * (0.45 + max(0.0, uv.y - 0.855) * 3.2);
        uv.x += (wPhase1 * 0.65 + wPhase2 * 0.35) * rippleAmp;
        uv.y += cos(uv.y * 90.0 - uTime * 2.0) * rippleAmp * 0.32;
    }

    uv = clamp(uv, vec2(0.002), vec2(0.996));
    vec3 texCol = texture2D(uTexture, uv).rgb;

    vec3 topSkyTone = vec3(0.045, 0.095, 0.195);
    vec3 waterDeepTone = vec3(0.035, 0.060, 0.115);
    vec3 col = mix(texCol, topSkyTone, clamp(skyFade * 0.92, 0.0, 1.0));
    col = mix(col, waterDeepTone, clamp(waterExtMask * 0.55, 0.0, 0.65));

    // Warm apartment window & lobby luminescence
    float warmth = max(0.0, col.r - col.b);
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    float warmWindow = smoothstep(0.10, 0.32, warmth) * smoothstep(0.25, 0.65, luma);
    float pulse = uReducedMotion > 0.5 ? 1.0 : (0.94 + 0.10 * sin(uTime * 1.6 + uv.y * 14.0 + uv.x * 9.0));
    col += vec3(0.22, 0.15, 0.05) * warmWindow * pulse * (0.45 + 0.55 * (towerMask + podiumMask));

    // Subtle diagonal architectural glass sweep
    if (towerMask > 0.05 && uReducedMotion < 0.5) {
        float sweepPos = fract(uTime * 0.10) * 2.2 - 0.6;
        float diag = (uv.x * 1.3 + uv.y * 0.6) - sweepPos;
        float sheen = exp(-diag * diag * 42.0) * 0.11 * towerMask;
        col += vec3(0.45, 0.68, 1.0) * sheen;
    }

    // Waterfront warm reflection shimmer
    if (waterMask > 0.05 && uReducedMotion < 0.5) {
        float shimmer = pow(max(0.0, sin(uv.y * 150.0 - uTime * 3.0 + sin(uv.x * 36.0) * 2.0)), 6.0);
        float centerWater = exp(-pow((uv.x - 0.495) * 4.5, 2.0));
        col += vec3(1.0, 0.80, 0.45) * shimmer * centerWater * waterMask * 0.17;
    }

    // Gentle twilight stars across upper dark sky
    if (baseUv.y < 0.34 && towerMask < 0.15) {
        vec2 starCell = floor(vUv * vec2(62.0, 36.0));
        vec2 starLocal = fract(vUv * vec2(62.0, 36.0)) - 0.5;
        float rnd = hash21(starCell);
        if (rnd > 0.968) {
            float d = length(starLocal);
            float twinkle = uReducedMotion > 0.5 ? 0.6 : (0.35 + 0.65 * sin(uTime * 2.2 + rnd * 60.0));
            float star = smoothstep(0.16, 0.0, d) * twinkle * (1.0 - smoothstep(0.12, 0.34, baseUv.y));
            col += vec3(0.85, 0.92, 1.0) * star * 0.65;
        }
    }

    float vig = 1.0 - smoothstep(0.55, 1.05, length((vUv - 0.5) * vec2(1.0, 1.05)));
    col *= mix(0.88, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader)
        return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

function getWebAssetUri(assetModule) {
    if (typeof assetModule === 'string')
        return assetModule;
    if (assetModule && typeof assetModule.uri === 'string')
        return assetModule.uri;
    if (assetModule && typeof assetModule.default === 'string')
        return assetModule.default;
    if (typeof Image.resolveAssetSource === 'function') {
        const resolved = Image.resolveAssetSource(assetModule);
        if (resolved && resolved.uri)
            return resolved.uri;
    }
    return null;
}

function WebApartment3DStage({ reducedMotion, selectedLabel, isActive, asBackground, compact, stageWidth, stageHeight, desktopAnchorX }) {
    const { t } = useTranslation();
    const hostRef = useRef(null);
    const pointerRef = useRef({ x: 0, y: 0 });
    const [fallbackMode, setFallbackMode] = useState(false);
    const [lowPowerMode, setLowPowerMode] = useState(false);
    const assetUri = useMemo(
        () => getWebAssetUri(compact ? BUILDING_PHOTO_MOBILE : BUILDING_PHOTO_DESKTOP),
        [compact]
    );

    useEffect(() => {
        if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
            return undefined;
        }
        const host = hostRef.current;
        if (!host || !assetUri) {
            setFallbackMode(true);
            return undefined;
        }

        let preloadLink = null;
        if (document.head && !document.querySelector(`link[data-hero-preload="${assetUri}"]`)) {
            preloadLink = document.createElement('link');
            preloadLink.rel = 'preload';
            preloadLink.as = 'image';
            preloadLink.href = assetUri;
            preloadLink.setAttribute('data-hero-preload', assetUri);
            document.head.appendChild(preloadLink);
        }

        const stageEl = document.createElement('div');
        stageEl.style.position = 'absolute';
        stageEl.style.top = '0';
        stageEl.style.right = '0';
        stageEl.style.bottom = '0';
        stageEl.style.left = '0';
        stageEl.style.width = '100%';
        stageEl.style.height = '100%';
        stageEl.style.willChange = 'transform';
        stageEl.style.backfaceVisibility = 'hidden';
        stageEl.style.transformOrigin = '50% 45%';
        stageEl.style.transform = 'perspective(1100px) translate3d(0, 0, 0) scale(1.04)';

        const posterImg = document.createElement('img');
        posterImg.src = assetUri;
        posterImg.alt = '';
        posterImg.decoding = 'async';
        posterImg.loading = 'eager';
        if ('fetchPriority' in posterImg) {
            posterImg.fetchPriority = 'high';
        }
        posterImg.style.position = 'absolute';
        posterImg.style.top = '0';
        posterImg.style.left = '0';
        posterImg.style.width = '100%';
        posterImg.style.height = '100%';
        posterImg.style.objectFit = 'cover';
        posterImg.style.objectPosition = compact ? '50% 44%' : '45% 48%';
        posterImg.style.display = 'block';
        posterImg.style.pointerEvents = 'none';
        posterImg.style.userSelect = 'none';

        const canvas = document.createElement('canvas');
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        canvas.style.opacity = '0';
        canvas.style.transition = 'opacity 260ms ease-out';
        canvas.style.pointerEvents = 'none';

        stageEl.appendChild(posterImg);
        stageEl.appendChild(canvas);
        host.innerHTML = '';
        host.appendChild(stageEl);

        const gl = canvas.getContext('webgl', {
            antialias: !compact,
            powerPreference: compact ? 'low-power' : 'default',
            alpha: false,
        }) || canvas.getContext('experimental-webgl');

        if (!gl) {
            setFallbackMode(true);
            return () => {
                if (preloadLink?.parentNode)
                    preloadLink.parentNode.removeChild(preloadLink);
            };
        }

        const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
        const program = vs && fs ? gl.createProgram() : null;
        if (!program) {
            setFallbackMode(true);
            return () => {
                if (preloadLink?.parentNode)
                    preloadLink.parentNode.removeChild(preloadLink);
            };
        }
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            setFallbackMode(true);
            return () => {
                if (preloadLink?.parentNode)
                    preloadLink.parentNode.removeChild(preloadLink);
            };
        }

        const posBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

        const aPosition = gl.getAttribLocation(program, 'aPosition');
        const uTexture = gl.getUniformLocation(program, 'uTexture');
        const uTime = gl.getUniformLocation(program, 'uTime');
        const uParallax = gl.getUniformLocation(program, 'uParallax');
        const uResolution = gl.getUniformLocation(program, 'uResolution');
        const uTexSize = gl.getUniformLocation(program, 'uTexSize');
        const uReducedMotion = gl.getUniformLocation(program, 'uReducedMotion');
        const uIsCompact = gl.getUniformLocation(program, 'uIsCompact');
        const uDesktopAnchorX = gl.getUniformLocation(program, 'uDesktopAnchorX');

        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        let disposed = false;
        let rafId = null;
        let imageLoaded = false;
        let canvasRevealed = false;
        let isVisible = true;
        let isTabVisible = typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';
        let texWidth = compact ? 960 : 1472;
        let texHeight = compact ? 454 : 696;
        let smoothX = 0;
        let smoothY = 0;
        let slowFrames = 0;
        let degrade = reducedMotion;
        let lastTs = performance.now();
        let elapsedAcc = 0;

        const syncRunningState = () => {
            if (disposed)
                return;
            const shouldAnimate = isActive && isVisible && isTabVisible && !degrade;
            if (shouldAnimate && rafId === null) {
                lastTs = performance.now();
                rafId = window.requestAnimationFrame(draw);
            }
            else if (!shouldAnimate && rafId !== null) {
                window.cancelAnimationFrame(rafId);
                rafId = null;
            }
        };

        const img = new window.Image();
        if (/^https?:\/\//i.test(assetUri) && !assetUri.startsWith(window.location.origin)) {
            img.crossOrigin = 'anonymous';
        }
        img.decoding = 'async';
        img.onload = () => {
            if (disposed)
                return;
            texWidth = img.naturalWidth || texWidth;
            texHeight = img.naturalHeight || texHeight;
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            imageLoaded = true;
            if (degrade || !isActive || !isVisible || !isTabVisible) {
                renderFrame(elapsedAcc);
            }
        };
        img.onerror = () => {
            if (!disposed)
                setFallbackMode(true);
        };
        img.src = assetUri;

        const resize = () => {
            if (!host)
                return;
            const rect = host.getBoundingClientRect();
            const dprCap = compact ? 1.25 : 1.75;
            const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
            const w = Math.max(240, Math.floor((rect.width || stageWidth) * dpr));
            const h = Math.max(220, Math.floor((rect.height || stageHeight) * dpr));
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
                gl.viewport(0, 0, w, h);
                if (imageLoaded && (degrade || !isActive || !isVisible || !isTabVisible)) {
                    renderFrame(elapsedAcc);
                }
            }
        };

        resize();
        const resizeRafId = window.requestAnimationFrame(resize);
        let resizeObserver = null;
        if (typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(resize);
            resizeObserver.observe(host);
        }
        else {
            window.addEventListener('resize', resize);
        }

        let intersectionObserver = null;
        if (typeof IntersectionObserver !== 'undefined') {
            intersectionObserver = new IntersectionObserver(
                (entries) => {
                    const entry = entries[0];
                    isVisible = entry ? entry.isIntersecting : true;
                    syncRunningState();
                },
                { threshold: 0.02 }
            );
            intersectionObserver.observe(host);
        }

        const onVisibilityChange = () => {
            isTabVisible = document.visibilityState !== 'hidden';
            syncRunningState();
        };
        document.addEventListener('visibilitychange', onVisibilityChange);

        const hasFinePointer = typeof window.matchMedia === 'function'
            && window.matchMedia('(pointer: fine)').matches;
        const onPointerMove = (e) => {
            if (e.pointerType && e.pointerType !== 'mouse')
                return;
            const w = Math.max(1, window.innerWidth);
            const h = Math.max(1, window.innerHeight);
            pointerRef.current = {
                x: (e.clientX / w - 0.5) * 1.6,
                y: (e.clientY / h - 0.5) * 1.2,
            };
        };
        const onPointerLeave = () => {
            pointerRef.current = { x: 0, y: 0 };
        };
        if (hasFinePointer) {
            window.addEventListener('pointermove', onPointerMove, { passive: true });
            window.addEventListener('pointerleave', onPointerLeave, { passive: true });
        }

        const onContextLost = (e) => {
            e.preventDefault();
            if (!disposed) {
                setFallbackMode(true);
            }
        };
        canvas.addEventListener('webglcontextlost', onContextLost);

        function renderFrame(elapsed) {
            if (!imageLoaded)
                return;

            gl.useProgram(program);
            gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
            gl.enableVertexAttribArray(aPosition);
            gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.uniform1i(uTexture, 0);
            gl.uniform1f(uTime, elapsed);
            gl.uniform2f(uParallax, smoothX, smoothY);
            gl.uniform2f(uResolution, canvas.width, canvas.height);
            gl.uniform2f(uTexSize, texWidth, texHeight);
            gl.uniform1f(uReducedMotion, degrade ? 1.0 : 0.0);
            gl.uniform1f(uIsCompact, compact ? 1.0 : 0.0);
            gl.uniform1f(uDesktopAnchorX, desktopAnchorX);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

            if (!canvasRevealed) {
                canvasRevealed = true;
                canvas.style.opacity = '1';
            }
        }

        function draw(ts) {
            if (disposed || !isActive || !isVisible || !isTabVisible) {
                rafId = null;
                return;
            }

            const rawDt = ts - lastTs;
            const dt = Math.min(120, Math.max(0, rawDt));
            lastTs = ts;

            if (!degrade && rawDt > 82 && rawDt < 500) {
                slowFrames += 1;
                if (slowFrames >= 10) {
                    degrade = true;
                    setLowPowerMode(true);
                }
            }
            else {
                slowFrames = Math.max(0, slowFrames - 1);
            }

            if (imageLoaded) {
                elapsedAcc += dt * 0.001;
                const orbitFreqX = compact ? 0.40 : 0.50;
                const orbitFreqY = compact ? 0.32 : 0.38;
                const autoX = degrade ? 0 : Math.sin(elapsedAcc * orbitFreqX) * (compact ? 0.55 : 0.50);
                const autoY = degrade ? 0 : Math.cos(elapsedAcc * orbitFreqY) * (compact ? 0.25 : 0.28);
                const targetX = (hasFinePointer ? pointerRef.current.x * 0.70 : 0) + autoX;
                const targetY = (hasFinePointer ? pointerRef.current.y * 0.50 : 0) + autoY;

                const lerpFactor = Math.min(0.14, 0.06 * (dt / 16.67 || 1));
                smoothX += (targetX - smoothX) * lerpFactor;
                smoothY += (targetY - smoothY) * lerpFactor;

                if (!degrade) {
                    const rx = (-smoothY * (compact ? 1.6 : 2.8)).toFixed(2);
                    const ry = (smoothX * (compact ? 2.4 : 3.8)).toFixed(2);
                    const tx = (-smoothX * (compact ? 3.0 : 5.5)).toFixed(2);
                    const baseScale = compact ? '1.03' : '1.05';
                    stageEl.style.transform = `perspective(1100px) translate3d(${tx}px, 0px, 0px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${baseScale})`;
                }
                else {
                    stageEl.style.transform = 'perspective(1100px) translate3d(0px, 0px, 0px) scale(1.02)';
                }

                renderFrame(elapsedAcc);
            }

            if (!degrade) {
                rafId = window.requestAnimationFrame(draw);
            }
            else {
                rafId = null;
            }
        }

        syncRunningState();

        return () => {
            disposed = true;
            window.cancelAnimationFrame(resizeRafId);
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
            }
            if (resizeObserver) {
                resizeObserver.disconnect();
            }
            else {
                window.removeEventListener('resize', resize);
            }
            if (intersectionObserver) {
                intersectionObserver.disconnect();
            }
            document.removeEventListener('visibilitychange', onVisibilityChange);
            if (hasFinePointer) {
                window.removeEventListener('pointermove', onPointerMove);
                window.removeEventListener('pointerleave', onPointerLeave);
            }
            canvas.removeEventListener('webglcontextlost', onContextLost);
            if (preloadLink?.parentNode) {
                preloadLink.parentNode.removeChild(preloadLink);
            }
            try {
                gl.deleteTexture(texture);
                gl.deleteBuffer(posBuffer);
                gl.deleteProgram(program);
                gl.deleteShader(vs);
                gl.deleteShader(fs);
                const loseExt = gl.getExtension('WEBGL_lose_context');
                if (loseExt)
                    loseExt.loseContext();
            }
            catch {
            }
            host.innerHTML = '';
        };
    }, [assetUri, compact, isActive, reducedMotion, stageHeight, stageWidth]);

    if (fallbackMode) {
        return (
          <NativeApartment3DStage
            reducedMotion={reducedMotion}
            selectedLabel={selectedLabel}
            isActive={isActive}
            asBackground={asBackground}
            compact={compact}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
            desktopAnchorX={desktopAnchorX}
          />
        );
    }

    return (
      <View style={[styles.sceneCanvasWrap, { width: stageWidth, height: stageHeight }]} pointerEvents="none">
        <View ref={hostRef} style={[styles.webCanvasHost, { width: stageWidth, height: stageHeight }]} pointerEvents="none"/>
        {!asBackground && lowPowerMode ? (
          <View style={styles.powerBadge}>
            <Text style={styles.powerBadgeText}>{t('Eco View')}</Text>
          </View>
        ) : null}
        {!asBackground && selectedLabel ? (
          <View style={styles.locationPill}>
            <TranslatedText style={styles.locationPillText} numberOfLines={1}>{selectedLabel}</TranslatedText>
          </View>
        ) : null}
      </View>
    );
}

function NativeApartment3DStage({ reducedMotion, selectedLabel, isActive, asBackground, compact, stageWidth, stageHeight }) {
    const orbit = useRef(new Animated.Value(0)).current;
    const pulse = useRef(new Animated.Value(0.45)).current;
    const sweep = useRef(new Animated.Value(0)).current;
    const [appVisible, setAppVisible] = useState(AppState.currentState === 'active');

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (nextState) => {
            setAppVisible(nextState === 'active');
        });
        return () => {
            subscription?.remove?.();
        };
    }, []);

    useEffect(() => {
        if (reducedMotion || !isActive || !appVisible)
            return undefined;

        orbit.setValue(0);
        sweep.setValue(0);

        const orbitLoop = Animated.loop(
            Animated.timing(orbit, {
                toValue: 1,
                duration: 15000,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        );
        const pulseLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, {
                    toValue: 0.78,
                    duration: 2800,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
                Animated.timing(pulse, {
                    toValue: 0.34,
                    duration: 2800,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
            ])
        );
        const sweepLoop = Animated.loop(
            Animated.timing(sweep, {
                toValue: 1,
                duration: 7200,
                easing: Easing.inOut(Easing.cubic),
                useNativeDriver: true,
            })
        );

        orbitLoop.start();
        pulseLoop.start();
        sweepLoop.start();
        return () => {
            orbitLoop.stop();
            pulseLoop.stop();
            sweepLoop.stop();
        };
    }, [appVisible, isActive, orbit, pulse, reducedMotion, sweep]);

    // Pure GPU-composited 2D/depth transforms (translate + scale) so Expo Go Android & iOS never clip 3D matrices
    const translateX = orbit.interpolate({
        inputRange: [0, 0.25, 0.5, 0.75, 1],
        outputRange: [0, 7, 0, -7, 0],
    });
    const translateY = orbit.interpolate({
        inputRange: [0, 0.25, 0.5, 0.75, 1],
        outputRange: [0, -4, 0, 4, 0],
    });
    const scaleBreath = orbit.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [1.04, 1.075, 1.04],
    });
    const sheenTranslate = sweep.interpolate({
        inputRange: [0, 1],
        outputRange: [-stageWidth * 0.85, stageWidth * 0.85],
    });
    const waterDrift = orbit.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [-10, 10, -10],
    });

    const isPortrait = stageHeight > stageWidth;

    // Proportional tower band matching the third reference photo: both tower sides + dusk sky flanks fit inside mobile width
    const heroBandHeight = isPortrait
        ? Math.round(Math.min(stageHeight * 0.62, stageWidth * 1.24))
        : stageHeight;
    const heroBandTop = isPortrait
        ? Math.round(Math.max(0, stageHeight * 0.07))
        : 0;
    const naturalCoverWidth = Math.round(Math.max(stageWidth, heroBandHeight * PHOTO_ASPECT));
    const reflectionHeight = isPortrait ? Math.max(140, stageHeight - (heroBandTop + heroBandHeight) + 32) : 0;

    const sparkles = useMemo(() => [
        { left: Math.round(stageWidth * 0.18), top: Math.round(heroBandTop + heroBandHeight * 0.12), size: 3 },
        { left: Math.round(stageWidth * 0.82), top: Math.round(heroBandTop + heroBandHeight * 0.10), size: 4 },
        { left: Math.round(stageWidth * 0.12), top: Math.round(heroBandTop + heroBandHeight * 0.24), size: 3 },
        { left: Math.round(stageWidth * 0.88), top: Math.round(heroBandTop + heroBandHeight * 0.20), size: 3 },
    ], [heroBandHeight, heroBandTop, stageWidth]);

    // Use static local require so Expo Go loads reliably offline & over LAN without asset resolution misses
    const photoSource = compact && Platform.OS === 'web' ? BUILDING_PHOTO_MOBILE : BUILDING_PHOTO_DESKTOP;

    return (
      <View style={[styles.nativeScene, { width: stageWidth, height: stageHeight }]} pointerEvents="none">
        {isPortrait && reflectionHeight > 0 ? (
          <View
            style={[
                styles.reflectionBand,
                {
                    top: heroBandTop + heroBandHeight - 28,
                    width: stageWidth,
                    height: reflectionHeight,
                },
            ]}
            pointerEvents="none"
          >
            <Image
              source={photoSource}
              style={{
                  width: naturalCoverWidth,
                  height: reflectionHeight,
                  opacity: 0.48,
                  transform: [{ scaleY: -1 }],
              }}
              resizeMode="cover"
            />
            <View style={styles.reflectionTint}/>
          </View>
        ) : null}

        <View
          style={[
              styles.portraitBandMask,
              {
                  top: heroBandTop,
                  width: stageWidth,
                  height: heroBandHeight,
              },
          ]}
          pointerEvents="none"
        >
          <Animated.View
            style={[
                styles.nativeCenterFrame,
                { width: naturalCoverWidth, height: heroBandHeight },
                reducedMotion
                    ? { transform: [{ scale: 1.02 }] }
                    : {
                        transform: [
                            { translateX },
                            { translateY },
                            { scale: scaleBreath },
                        ],
                    },
            ]}
          >
            <Image
              source={photoSource}
              style={{ width: naturalCoverWidth, height: heroBandHeight }}
              resizeMode="cover"
            />
          </Animated.View>

          {heroBandTop > 0 ? <View style={[styles.skyTopBlend, { width: stageWidth }]}/> : null}
          {isPortrait ? <View style={[styles.waterBottomBlend, { width: stageWidth }]}/> : null}
        </View>

        {!reducedMotion && isActive ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={[
                  styles.glassSheenStreak,
                  {
                      height: heroBandHeight,
                      top: heroBandTop,
                      transform: [{ translateX: sheenTranslate }, { rotate: '14deg' }],
                  },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                  styles.lobbyGlowOverlay,
                  {
                      top: Math.round(heroBandTop + heroBandHeight * 0.72),
                      left: Math.round(stageWidth * 0.24),
                      width: Math.round(stageWidth * 0.52),
                      opacity: pulse,
                  },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                  styles.waterShimmerBar,
                  {
                      top: Math.round(heroBandTop + heroBandHeight * 0.87),
                      left: Math.round(stageWidth * 0.20),
                      width: Math.round(stageWidth * 0.60),
                      opacity: pulse,
                      transform: [{ translateX: waterDrift }],
                  },
              ]}
            />
            {sparkles.map((sp, idx) => (
              <Animated.View
                key={idx}
                pointerEvents="none"
                style={[
                    styles.starSparkle,
                    {
                        left: sp.left,
                        top: sp.top,
                        width: sp.size,
                        height: sp.size,
                        borderRadius: sp.size / 2,
                        opacity: pulse,
                    },
                ]}
              />
            ))}
          </>
        ) : null}

        {!asBackground && selectedLabel ? (
          <View style={styles.locationPill}>
            <Text style={styles.locationPillText} numberOfLines={1}>{selectedLabel}</Text>
          </View>
        ) : null}
      </View>
    );
}

export function Apartment3DScene({
    selectedLabel,
    isActive = true,
    asBackground = false,
    compact = false,
    stageWidth: propWidth,
    stageHeight: propHeight,
    desktopAnchorX = 0.60,
}) {
    const windowDims = useWindowDimensions();
    const stageWidth = Math.max(1, Math.round(propWidth || windowDims.width));
    const stageHeight = Math.max(1, Math.round(propHeight || windowDims.height));
    const [reducedMotion, setReducedMotion] = useState(false);

    useEffect(() => {
        let mounted = true;
        let mq = null;
        const onMotionChange = (event) => {
            if (mounted)
                setReducedMotion(Boolean(event.matches));
        };

        if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            mq = window.matchMedia('(prefers-reduced-motion: reduce)');
            if (mounted)
                setReducedMotion(Boolean(mq.matches));
            mq.addEventListener?.('change', onMotionChange);
        }
        else if (AccessibilityInfo?.isReduceMotionEnabled) {
            AccessibilityInfo.isReduceMotionEnabled()
                .then((enabled) => {
                    if (mounted)
                        setReducedMotion(Boolean(enabled));
                })
                .catch(() => {});
        }
        return () => {
            mounted = false;
            mq?.removeEventListener?.('change', onMotionChange);
        };
    }, []);

    if (Platform.OS === 'web') {
        return (
          <WebApartment3DStage
            reducedMotion={reducedMotion}
            selectedLabel={selectedLabel}
            isActive={isActive}
            asBackground={asBackground}
            compact={compact}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
            desktopAnchorX={desktopAnchorX}
          />
        );
    }
    return (
      <NativeApartment3DStage
        reducedMotion={reducedMotion}
        selectedLabel={selectedLabel}
        isActive={isActive}
        asBackground={asBackground}
        compact={compact}
        stageWidth={stageWidth}
        stageHeight={stageHeight}
      />
    );
}

const styles = StyleSheet.create({
    sceneCanvasWrap: {
        position: 'relative',
        backgroundColor: '#091428',
        overflow: 'hidden',
    },
    webCanvasHost: {
        position: 'relative',
    },
    powerBadge: {
        position: 'absolute',
        top: 12,
        right: 12,
        backgroundColor: 'rgba(15, 23, 42, 0.78)',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.35)',
    },
    powerBadgeText: {
        color: '#CBD5E1',
        fontSize: 11,
        fontWeight: '700',
    },
    locationPill: {
        position: 'absolute',
        left: 14,
        right: 14,
        bottom: 14,
        backgroundColor: 'rgba(15, 23, 42, 0.84)',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.32)',
    },
    locationPillText: {
        color: '#F8FAFC',
        fontSize: 12.5,
        fontWeight: '700',
        textAlign: 'center',
    },
    nativeScene: {
        position: 'relative',
        backgroundColor: '#0A162C',
        overflow: 'hidden',
    },
    portraitBandMask: {
        position: 'absolute',
        left: 0,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
    },
    nativeCenterFrame: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    skyTopBlend: {
        position: 'absolute',
        top: 0,
        left: 0,
        height: 44,
        backgroundColor: 'rgba(10, 22, 44, 0.40)',
    },
    waterBottomBlend: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        height: 36,
        backgroundColor: 'rgba(7, 13, 26, 0.44)',
    },
    reflectionBand: {
        position: 'absolute',
        left: 0,
        overflow: 'hidden',
        alignItems: 'center',
    },
    reflectionTint: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(7, 13, 26, 0.50)',
    },
    glassSheenStreak: {
        position: 'absolute',
        width: 72,
        backgroundColor: 'rgba(147, 197, 253, 0.08)',
    },
    lobbyGlowOverlay: {
        position: 'absolute',
        height: 38,
        borderRadius: 20,
        backgroundColor: 'rgba(253, 224, 130, 0.16)',
    },
    waterShimmerBar: {
        position: 'absolute',
        height: 16,
        borderRadius: 10,
        backgroundColor: 'rgba(253, 224, 130, 0.15)',
    },
    starSparkle: {
        position: 'absolute',
        backgroundColor: '#E2E8F0',
    },
});
