import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';

/**
 * 3D-styled animated role selection card for both Web (3D perspective hover tilt + sheen)
 * and Mobile (tactile spring press + floating 3D emblem).
 */
export function Role3DCard({
    index = 0,
    title,
    subtitle,
    icon,
    accentColor = '#1D4ED8',
    badgeBg = '#EFF6FF',
    depthColor = '#BFDBFE',
    isSelected = false,
    showChevron = false,
    disabled = false,
    fullWidth = false,
    compact = false,
    reducedMotion = false,
    onPress,
    testID,
}) {
    const entranceAnim = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
    const floatAnim = useRef(new Animated.Value(0)).current;
    const pressAnim = useRef(new Animated.Value(0)).current;

    const [hovered, setHovered] = useState(false);
    const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

    useEffect(() => {
        if (reducedMotion) {
            entranceAnim.setValue(1);
            return undefined;
        }
        entranceAnim.setValue(0);
        const anim = Animated.timing(entranceAnim, {
            toValue: 1,
            duration: 420,
            delay: Math.min(index, 5) * 65,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        });
        anim.start();
        return () => anim.stop();
    }, [entranceAnim, index, reducedMotion]);

    useEffect(() => {
        if (reducedMotion) {
            floatAnim.setValue(0);
            return undefined;
        }
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(floatAnim, {
                    toValue: 1,
                    duration: 2100 + (index % 3) * 250,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
                Animated.timing(floatAnim, {
                    toValue: 0,
                    duration: 2100 + (index % 3) * 250,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
            ])
        );
        loop.start();
        return () => loop.stop();
    }, [floatAnim, index, reducedMotion]);

    function handlePressIn() {
        Animated.spring(pressAnim, {
            toValue: 1,
            speed: 36,
            bounciness: 4,
            useNativeDriver: true,
        }).start();
    }

    function handlePressOut() {
        Animated.spring(pressAnim, {
            toValue: 0,
            speed: 28,
            bounciness: 8,
            useNativeDriver: true,
        }).start();
    }

    function handleMouseMove(e) {
        if (Platform.OS !== 'web' || reducedMotion)
            return;
        const rect = e.currentTarget?.getBoundingClientRect?.();
        if (!rect || !rect.width || !rect.height)
            return;
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        setTilt({
            rx: Number((-ny * 8).toFixed(2)),
            ry: Number((nx * 10).toFixed(2)),
        });
    }

    function handleHoverOut() {
        setHovered(false);
        setTilt({ rx: 0, ry: 0 });
    }

    const entranceTranslateY = entranceAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [16, 0],
    });
    const entranceScale = entranceAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0.93, 1],
    });
    const pressScale = pressAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0.965],
    });
    const iconFloatY = floatAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, -2.8],
    });

    const webTiltStyle = Platform.OS === 'web'
        ? {
            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 200ms ease, border-color 180ms ease, background-color 180ms ease',
            transform: hovered && !disabled && !reducedMotion
                ? `perspective(760px) translateY(-3px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(1.018)`
                : 'perspective(760px) translateY(0px) rotateX(0deg) rotateY(0deg) scale(1)',
            boxShadow: isSelected
                ? '0 10px 24px rgba(37, 99, 235, 0.22), inset 0 1px 0 rgba(255,255,255,0.9)'
                : hovered
                    ? '0 12px 24px rgba(15, 23, 42, 0.14), inset 0 1px 0 rgba(255,255,255,0.95)'
                    : '0 4px 12px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255,255,255,0.85)',
        }
        : null;

    return (
      <Animated.View
        style={[
            fullWidth ? styles.cardWrapFull : styles.cardWrapHalf,
            {
                opacity: entranceAnim,
                transform: [
                    { translateY: entranceTranslateY },
                    { scale: Animated.multiply(entranceScale, pressScale) },
                ],
            },
        ]}
      >
        <Pressable
          disabled={disabled}
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onHoverIn={() => setHovered(true)}
          onHoverOut={handleHoverOut}
          {...(Platform.OS === 'web' ? { onMouseMove: handleMouseMove } : {})}
          accessibilityRole="button"
          accessibilityState={{ selected: isSelected, disabled }}
          testID={testID}
          style={[
              styles.card,
              compact && styles.cardCompact,
              isSelected && styles.cardSelected,
              hovered && !isSelected && styles.cardHover,
              webTiltStyle,
          ]}
        >
          {/* 3D Layered Role Emblem */}
          <View style={[styles.emblemStage, compact && styles.emblemStageCompact]}>
            <View style={[styles.emblemDepthPlate, { backgroundColor: depthColor }]} />
            <Animated.View
              style={[
                  styles.emblemFace,
                  compact && styles.emblemFaceCompact,
                  { backgroundColor: badgeBg, borderColor: `${accentColor}30` },
                  !reducedMotion && { transform: [{ translateY: iconFloatY }] },
              ]}
            >
              <View style={styles.emblemGloss} />
              <MaterialCommunityIcons name={icon} size={compact ? 18 : 20} color={accentColor} />
            </Animated.View>
          </View>

          <View style={styles.copyWrap}>
            <Text style={[styles.title, compact && styles.titleCompact, isSelected && styles.titleActive]} numberOfLines={1}>
              {title}
            </Text>
            <Text style={[styles.subtitle, compact && styles.subtitleCompact]} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>

          {showChevron ? (
            <MaterialCommunityIcons name="chevron-right" size={18} color="#475569" />
          ) : isSelected ? (
            <View style={styles.checkBadge}>
              <MaterialCommunityIcons name="check-circle" size={18} color="#2563EB" />
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
    );
}

const styles = StyleSheet.create({
    cardWrapHalf: {
        width: '48.6%',
        minWidth: 136,
    },
    cardWrapFull: {
        width: '100%',
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 58,
        paddingVertical: 9,
        paddingHorizontal: 11,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: 'rgba(203, 213, 225, 0.9)',
        backgroundColor: 'rgba(255, 255, 255, 0.94)',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 3,
    },
    cardCompact: {
        minHeight: 52,
        paddingVertical: 7,
        paddingHorizontal: 9,
        gap: 8,
    },
    cardHover: {
        borderColor: '#93C5FD',
        backgroundColor: '#FFFFFF',
    },
    cardSelected: {
        borderColor: '#2563EB',
        backgroundColor: '#EFF6FF',
    },
    emblemStage: {
        position: 'relative',
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emblemStageCompact: {
        width: 34,
        height: 34,
    },
    emblemDepthPlate: {
        position: 'absolute',
        width: 34,
        height: 34,
        borderRadius: 11,
        top: 4,
        left: 3,
        opacity: 0.85,
    },
    emblemFace: {
        width: 35,
        height: 35,
        borderRadius: 11,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.14,
        shadowRadius: 4,
        elevation: 2,
    },
    emblemFaceCompact: {
        width: 32,
        height: 32,
        borderRadius: 10,
    },
    emblemGloss: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '46%',
        backgroundColor: 'rgba(255, 255, 255, 0.55)',
    },
    copyWrap: {
        flex: 1,
        minWidth: 0,
    },
    title: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0F172A',
        letterSpacing: -0.1,
    },
    titleCompact: {
        fontSize: 12,
    },
    titleActive: {
        color: '#1E40AF',
    },
    subtitle: {
        fontSize: 11.2,
        color: '#64748B',
        marginTop: 1,
    },
    subtitleCompact: {
        fontSize: 10.5,
    },
    checkBadge: {
        alignItems: 'center',
        justifyContent: 'center',
    },
});
