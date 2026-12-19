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

import COURTYARD_PHOTO from '../../assets/login-courtyard-bg.jpg';

const VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
    vUv = (aPosition + 1.0) * 0.5;
    vUv.y = 1.0 - vUv.y;
    gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

// 3D depth parallax + illuminated pool ripples + warm window/clubhouse luminescence + twilight stars
const FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uTexture;
uniform float uTime;
uniform vec2 uParallax;
uniform vec2 uResolution;
uniform vec2 uTexSize;
uniform float uReducedMotion;
uniform float uIsCompact;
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

    vec2 baseUv = (vUv - 0.5) * coverScale * 0.94 + 0.5;

    // Depth layers: left & right apartment wings closer than center dusk sky
    float leftWing = (1.0 - smoothstep(0.18, 0.44, baseUv.x)) * (1.0 - smoothstep(0.68, 0.82, baseUv.y));
    float rightWing = smoothstep(0.58, 0.82, baseUv.x) * (1.0 - smoothstep(0.66, 0.80, baseUv.y));
    float buildingsMask = clamp(leftWing + rightWing, 0.0, 1.0);

    // Swimming pool foreground region (lower-left to center)
    float poolX = (1.0 - smoothstep(0.45, 0.68, baseUv.x));
    float poolY = smoothstep(0.66, 0.76, baseUv.y);
    float poolMask = poolX * poolY;

    float depth = mix(0.10, 0.85, buildingsMask);
    depth = max(depth, mix(0.10, 0.95, poolY));

    float parallaxStrength = mix(0.028, 0.016, uIsCompact);
    vec2 uv = baseUv - uParallax * (depth - 0.40) * parallaxStrength;

    if (poolMask > 0.02 && uReducedMotion < 0.5) {
        float w1 = sin(uv.y * 110.0 - uTime * 2.2 + uv.x * 18.0);
        float w2 = cos(uv.y * 72.0 + uTime * 1.6 - uv.x * 26.0);
        float amp = 0.0028 * poolMask;
        uv.x += (w1 * 0.6 + w2 * 0.4) * amp;
        uv.y += cos(uv.y * 88.0 - uTime * 1.9) * amp * 0.35;
    }

    uv = clamp(uv, vec2(0.002), vec2(0.996));
    vec3 col = texture2D(uTexture, uv).rgb;

    // Warm apartment window & clubhouse glow
    float warmth = max(0.0, col.r - col.b);
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    float warmMask = smoothstep(0.12, 0.34, warmth) * smoothstep(0.28, 0.68, luma);
    float pulse = uReducedMotion > 0.5 ? 1.0 : (0.94 + 0.09 * sin(uTime * 1.5 + uv.x * 10.0 + uv.y * 12.0));
    col += vec3(0.20, 0.14, 0.04) * warmMask * pulse * 0.65;

    // Pool shimmer highlights
    if (poolMask > 0.05 && uReducedMotion < 0.5) {
        float shimmer = pow(max(0.0, sin(uv.y * 140.0 - uTime * 2.6 + sin(uv.x * 30.0) * 2.0)), 6.0);
        col += vec3(0.45, 0.72, 1.0) * shimmer * poolMask * 0.09;
    }

    // Subtle twilight stars in open center sky
    if (baseUv.y < 0.34 && buildingsMask < 0.15) {
        vec2 starCell = floor(vUv * vec2(60.0, 34.0));
        vec2 starLocal = fract(vUv * vec2(60.0, 34.0)) - 0.5;
        float rnd = hash21(starCell);
        if (rnd > 0.97) {
            float d = length(starLocal);
            float twinkle = uReducedMotion > 0.5 ? 0.6 : (0.35 + 0.65 * sin(uTime * 2.0 + rnd * 55.0));
            float star = smoothstep(0.16, 0.0, d) * twinkle * (1.0 - smoothstep(0.10, 0.34, baseUv.y));
            col += vec3(0.85, 0.92, 1.0) * star * 0.55;
        }
    }

    float vig = 1.0 - smoothstep(0.58, 1.08, length((vUv - 0.5) * vec2(1.0, 1.04)));
    col *= mix(0.86, 1.0, vig);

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

function WebCourtyardStage({ reducedMotion, isActive, compact, stageWidth, stageHeight }) {
    const hostRef = useRef(null);
    const pointerRef = useRef({ x: 0, y: 0 });
    const assetUri = useMemo(() => getWebAssetUri(COURTYARD_PHOTO), []);

    useEffect(() => {
        if (Platform.OS !== 'web' || typeof globalThis === 'undefined' || !globalThis.document) {
            return undefined;
        }
        const doc = globalThis.document;
        const win = globalThis;
        const host = hostRef.current;
        if (!host || !assetUri)
            return undefined;

        const stageEl = doc.createElement('div');
        stageEl.style.position = 'absolute';
        stageEl.style.inset = '0';
        stageEl.style.width = '100%';
        stageEl.style.height = '100%';
        stageEl.style.willChange = 'transform';
        stageEl.style.backfaceVisibility = 'hidden';
        stageEl.style.transformOrigin = '50% 50%';
        stageEl.style.transform = 'perspective(1100px) translate3d(0, 0, 0) scale(1.04)';

        const posterImg = doc.createElement('img');
        posterImg.src = assetUri;
        posterImg.alt = '';
        posterImg.decoding = 'async';
        posterImg.style.position = 'absolute';
        posterImg.style.inset = '0';
        posterImg.style.width = '100%';
        posterImg.style.height = '100%';
        posterImg.style.objectFit = 'cover';
        posterImg.style.objectPosition = '50% 50%';
        posterImg.style.display = 'block';
        posterImg.style.pointerEvents = 'none';
        posterImg.style.userSelect = 'none';

        const canvas = doc.createElement('canvas');
        canvas.style.position = 'absolute';
        canvas.style.inset = '0';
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
            return undefined;
        }

        const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
        const program = vs && fs ? gl.createProgram() : null;
        if (!program)
            return undefined;

        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
            return undefined;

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
        let isTabVisible = doc.visibilityState !== 'hidden';
        let texWidth = 1408;
        let texHeight = 768;
        let smoothX = 0;
        let smoothY = 0;
        let lastTs = win.performance.now();
        let elapsedAcc = 0;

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
            gl.uniform1f(uReducedMotion, reducedMotion ? 1.0 : 0.0);
            gl.uniform1f(uIsCompact, compact ? 1.0 : 0.0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            if (!canvasRevealed) {
                canvasRevealed = true;
                canvas.style.opacity = '1';
            }
        }

        function draw(ts) {
            if (disposed || !isActive || !isTabVisible) {
                rafId = null;
                return;
            }
            const dt = Math.min(120, Math.max(0, ts - lastTs));
            lastTs = ts;
            if (imageLoaded) {
                elapsedAcc += dt * 0.001;
                const autoX = reducedMotion ? 0 : Math.sin(elapsedAcc * 0.44) * 0.45;
                const autoY = reducedMotion ? 0 : Math.cos(elapsedAcc * 0.34) * 0.24;
                const targetX = pointerRef.current.x * 0.65 + autoX;
                const targetY = pointerRef.current.y * 0.45 + autoY;
                const lerp = Math.min(0.14, 0.06 * (dt / 16.67 || 1));
                smoothX += (targetX - smoothX) * lerp;
                smoothY += (targetY - smoothY) * lerp;
                if (!reducedMotion) {
                    const rx = (-smoothY * (compact ? 1.4 : 2.4)).toFixed(2);
                    const ry = (smoothX * (compact ? 2.0 : 3.2)).toFixed(2);
                    const tx = (-smoothX * (compact ? 2.5 : 4.5)).toFixed(2);
                    stageEl.style.transform = `perspective(1100px) translate3d(${tx}px, 0px, 0px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${compact ? '1.03' : '1.05'})`;
                }
                renderFrame(elapsedAcc);
            }
            if (!reducedMotion) {
                rafId = win.requestAnimationFrame(draw);
            }
        }

        const syncRunning = () => {
            if (disposed)
                return;
            const shouldRun = isActive && isTabVisible && !reducedMotion;
            if (shouldRun && rafId === null) {
                lastTs = win.performance.now();
                rafId = win.requestAnimationFrame(draw);
            }
            else if (!shouldRun && rafId !== null) {
                win.cancelAnimationFrame(rafId);
                rafId = null;
            }
        };

        const img = new win.Image();
        img.decoding = 'async';
        img.onload = () => {
            if (disposed)
                return;
            texWidth = img.naturalWidth || texWidth;
            texHeight = img.naturalHeight || texHeight;
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
            imageLoaded = true;
            if (reducedMotion || !isActive || !isTabVisible) {
                renderFrame(elapsedAcc);
            }
        };
        img.src = assetUri;

        const resize = () => {
            if (!host)
                return;
            const rect = host.getBoundingClientRect();
            const dpr = Math.min(win.devicePixelRatio || 1, compact ? 1.25 : 1.75);
            const w = Math.max(240, Math.floor((rect.width || stageWidth) * dpr));
            const h = Math.max(220, Math.floor((rect.height || stageHeight) * dpr));
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
                gl.viewport(0, 0, w, h);
                if (imageLoaded && (reducedMotion || !isActive || !isTabVisible)) {
                    renderFrame(elapsedAcc);
                }
            }
        };
        resize();
        const resizeRafId = win.requestAnimationFrame(resize);

        const onPointerMove = (e) => {
            if (e.pointerType && e.pointerType !== 'mouse')
                return;
            pointerRef.current = {
                x: (e.clientX / Math.max(1, win.innerWidth) - 0.5) * 1.6,
                y: (e.clientY / Math.max(1, win.innerHeight) - 0.5) * 1.2,
            };
        };
        const onPointerLeave = () => {
            pointerRef.current = { x: 0, y: 0 };
        };
        const onVisibilityChange = () => {
            isTabVisible = doc.visibilityState !== 'hidden';
            syncRunning();
        };
        win.addEventListener('pointermove', onPointerMove, { passive: true });
        win.addEventListener('pointerleave', onPointerLeave, { passive: true });
        win.addEventListener('resize', resize);
        doc.addEventListener('visibilitychange', onVisibilityChange);

        syncRunning();

        return () => {
            disposed = true;
            win.cancelAnimationFrame(resizeRafId);
            if (rafId !== null)
                win.cancelAnimationFrame(rafId);
            win.removeEventListener('pointermove', onPointerMove);
            win.removeEventListener('pointerleave', onPointerLeave);
            win.removeEventListener('resize', resize);
            doc.removeEventListener('visibilitychange', onVisibilityChange);
            host.innerHTML = '';
        };
    }, [assetUri, compact, isActive, reducedMotion, stageHeight, stageWidth]);

    return <View ref={hostRef} style={styles.webHost} pointerEvents="none" />;
}

function NativeCourtyardStage({ reducedMotion, isActive, stageWidth, stageHeight }) {
    const orbit = useRef(new Animated.Value(0)).current;
    const [appActive, setAppActive] = useState(AppState.currentState === 'active');

    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            setAppActive(state === 'active');
        });
        return () => sub.remove();
    }, []);

    useEffect(() => {
        if (reducedMotion || !isActive || !appActive)
            return undefined;
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(orbit, {
                    toValue: 1,
                    duration: 5000,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
                Animated.timing(orbit, {
                    toValue: 0,
                    duration: 5000,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
            ])
        );
        loop.start();
        return () => loop.stop();
    }, [appActive, isActive, orbit, reducedMotion]);

    const panX = orbit.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] });
    const scale = orbit.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1.04, 1.06, 1.04] });

    return (
      <View style={[styles.nativeScene, { width: stageWidth, height: stageHeight }]} pointerEvents="none">
        <Animated.Image
          source={COURTYARD_PHOTO}
          resizeMode="cover"
          style={[
              styles.nativeImg,
              { width: stageWidth, height: stageHeight },
              !reducedMotion && { transform: [{ translateX: panX }, { scale }] },
          ]}
        />
      </View>
    );
}

export function Login3DBackdrop({ isActive = true, compact = false, stageWidth: propWidth, stageHeight: propHeight }) {
    const dims = useWindowDimensions();
    const stageWidth = Math.max(1, Math.round(propWidth || dims.width));
    const stageHeight = Math.max(1, Math.round(propHeight || dims.height));
    const [reducedMotion, setReducedMotion] = useState(false);

    useEffect(() => {
        let mounted = true;
        if (Platform.OS === 'web' && typeof globalThis !== 'undefined' && typeof globalThis.matchMedia === 'function') {
            const mq = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
            if (mounted)
                setReducedMotion(Boolean(mq.matches));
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
        };
    }, []);

    if (Platform.OS === 'web') {
        return (
          <WebCourtyardStage
            reducedMotion={reducedMotion}
            isActive={isActive}
            compact={compact}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
          />
        );
    }

    return (
      <NativeCourtyardStage
        reducedMotion={reducedMotion}
        isActive={isActive}
        stageWidth={stageWidth}
        stageHeight={stageHeight}
      />
    );
}

const styles = StyleSheet.create({
    webHost: {
        ...StyleSheet.absoluteFillObject,
        overflow: 'hidden',
        backgroundColor: '#0A162C',
    },
    nativeScene: {
        position: 'relative',
        overflow: 'hidden',
        backgroundColor: '#0A162C',
    },
    nativeImg: {
        position: 'absolute',
        top: 0,
        left: 0,
    },
});
