import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase, isSupabaseConfigured } from '../supabase';
import { COLORS, RADIUS, SPACING } from '../theme';
import { GOALS } from '../data/presets';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthScreen({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedGoal, setSelectedGoal] = useState(GOALS[1]); // 'Build Muscle'
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  const isSignup = mode === 'signup';

  const switchMode = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setError('');
    setInfoMessage('');
  };

  const handleSubmit = async () => {
    if (loading) return;
    setError('');
    setInfoMessage('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase is not configured. Check src/supabase.js.');
      return;
    }

    if (isSignup && cleanName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (isSignup) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: cleanName,
              goal: selectedGoal,
            },
          },
        });

        if (signUpError) {
          setError(signUpError.message || 'Could not create account.');
          return;
        }

        if (data?.session?.user) {
          try {
            await supabase.from('profiles').upsert({
              id: data.session.user.id,
              name: cleanName,
              goal: selectedGoal,
              updated_at: new Date().toISOString(),
            });
          } catch {
            // Profile will also be initialized automatically during sync
          }
          onAuthSuccess?.(data.session);
        } else {
          setInfoMessage(
            'Account created! Please verify your email or turn off "Confirm email" in Supabase Auth settings, then sign in.'
          );
          setMode('login');
          setPassword('');
        }
      } else {
        const { data, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });

        if (signInError) {
          setError(signInError.message || 'Invalid email or password.');
          return;
        }

        if (data?.session) {
          onAuthSuccess?.(data.session);
        }
      }
    } catch (err) {
      setError(
        err?.message || 'Network error. Please check your internet connection.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Brand Header */}
          <View style={styles.brandBlock}>
            <View style={styles.logoBadge}>
              <Ionicons name="flash" size={32} color={COLORS.textOnPrimary} />
            </View>
            <Text style={styles.brandTitle}>FitPulse</Text>
            <Text style={styles.brandSubtitle}>
              Smart workouts, hydration & progress tracking
            </Text>
          </View>

          {/* Feature Pills */}
          <View style={styles.pillRow}>
            <View style={styles.featurePill}>
              <Ionicons name="barbell-outline" size={14} color={COLORS.primary} />
              <Text style={styles.featurePillText}>Live Timer</Text>
            </View>
            <View style={styles.featurePill}>
              <Ionicons name="water-outline" size={14} color={COLORS.cyan} />
              <Text style={styles.featurePillText}>Hydration</Text>
            </View>
            <View style={styles.featurePill}>
              <Ionicons name="cloud-done-outline" size={14} color={COLORS.emerald} />
              <Text style={styles.featurePillText}>Cloud Sync</Text>
            </View>
          </View>

          {/* Auth Card */}
          <View style={styles.card}>
            {/* Mode Switcher */}
            <View style={styles.segmentWrap}>
              <TouchableOpacity
                style={[styles.segmentBtn, !isSignup && styles.segmentBtnActive]}
                onPress={() => switchMode('login')}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    !isSignup && styles.segmentTextActive,
                  ]}
                >
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segmentBtn, isSignup && styles.segmentBtnActive]}
                onPress={() => switchMode('signup')}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    isSignup && styles.segmentTextActive,
                  ]}
                >
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.cardHeading}>
              {isSignup ? 'Start your fitness journey' : 'Welcome back, athlete'}
            </Text>
            <Text style={styles.cardSubheading}>
              {isSignup
                ? 'Create an account to sync your workouts across devices.'
                : 'Sign in to access your workouts, weights & daily goals.'}
            </Text>

            {/* Full Name (Sign Up only) */}
            {isSignup && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Full Name</Text>
                <View
                  style={[
                    styles.inputWrap,
                    focusedField === 'name' && styles.inputWrapFocused,
                  ]}
                >
                  <Ionicons
                    name="person-outline"
                    size={18}
                    color={
                      focusedField === 'name' ? COLORS.primary : COLORS.textMuted
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Ali Hassan"
                    placeholderTextColor={COLORS.textMuted}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    onFocus={() => setFocusedField('name')}
                    onBlur={() => setFocusedField(null)}
                    returnKeyType="next"
                  />
                </View>
              </View>
            )}

            {/* Email */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Email Address</Text>
              <View
                style={[
                  styles.inputWrap,
                  focusedField === 'email' && styles.inputWrapFocused,
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={
                    focusedField === 'email' ? COLORS.primary : COLORS.textMuted
                  }
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="you@example.com"
                  placeholderTextColor={COLORS.textMuted}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  returnKeyType="next"
                />
              </View>
            </View>

            {/* Password */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Password</Text>
              <View
                style={[
                  styles.inputWrap,
                  focusedField === 'password' && styles.inputWrapFocused,
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={
                    focusedField === 'password'
                      ? COLORS.primary
                      : COLORS.textMuted
                  }
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Minimum 6 characters"
                  placeholderTextColor={COLORS.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  onSubmitEditing={handleSubmit}
                  returnKeyType="done"
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={19}
                    color={COLORS.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Fitness Goal Selector (Sign Up only) */}
            {isSignup && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Primary Goal</Text>
                <View style={styles.goalRow}>
                  {GOALS.map((goal) => {
                    const active = selectedGoal === goal;
                    return (
                      <TouchableOpacity
                        key={goal}
                        style={[
                          styles.goalChip,
                          active && styles.goalChipActive,
                        ]}
                        onPress={() => setSelectedGoal(goal)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.goalChipText,
                            active && styles.goalChipTextActive,
                          ]}
                        >
                          {goal}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Inline Error Message */}
            {!!error && (
              <View style={styles.errorBox}>
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={COLORS.danger}
                  style={styles.bannerIcon}
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Inline Info Message */}
            {!!infoMessage && (
              <View style={styles.infoBox}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={COLORS.emerald}
                  style={styles.bannerIcon}
                />
                <Text style={styles.infoText}>{infoMessage}</Text>
              </View>
            )}

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.textOnPrimary} size="small" />
              ) : (
                <View style={styles.btnInner}>
                  <Text style={styles.primaryBtnText}>
                    {isSignup ? 'Create Account' : 'Sign In'}
                  </Text>
                  <Ionicons
                    name="arrow-forward"
                    size={18}
                    color={COLORS.textOnPrimary}
                    style={styles.btnIcon}
                  />
                </View>
              )}
            </TouchableOpacity>

            {/* Bottom Switch Link */}
            <TouchableOpacity
              style={styles.switchLink}
              onPress={() => switchMode(isSignup ? 'login' : 'signup')}
              activeOpacity={0.7}
            >
              <Text style={styles.switchLinkMuted}>
                {isSignup
                  ? 'Already have an account? '
                  : "Don't have an account? "}
                <Text style={styles.switchLinkAccent}>
                  {isSignup ? 'Sign In' : 'Sign Up'}
                </Text>
              </Text>
            </TouchableOpacity>
          </View>

          {/* Footer Note */}
          <View style={styles.footerRow}>
            <Ionicons
              name="shield-checkmark-outline"
              size={14}
              color={COLORS.textMuted}
            />
            <Text style={styles.footerText}>
              {isSupabaseConfigured
                ? 'Secured with Supabase Auth & offline persistence'
                : 'Supabase keys missing in src/supabase.js'}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: Platform.OS === 'ios' ? 60 : 44,
    paddingBottom: 32,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
    shadowColor: COLORS.primary,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  brandTitle: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: -0.6,
  },
  brandSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    marginBottom: SPACING.lg,
  },
  featurePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    paddingHorizontal: 11,
    paddingVertical: 5,
    marginHorizontal: 4,
    marginBottom: 6,
  },
  featurePillText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 5,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceInput,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.lg,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  segmentText: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: COLORS.text,
    fontWeight: '700',
  },
  cardHeading: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
  },
  cardSubheading: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: SPACING.lg,
    lineHeight: 19,
  },
  fieldGroup: {
    marginBottom: SPACING.md,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 7,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    height: 50,
  },
  inputWrapFocused: {
    borderColor: COLORS.primary,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    color: COLORS.text,
    fontSize: 15,
    paddingVertical: 0,
  },
  goalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  goalChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceInput,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    marginBottom: 8,
  },
  goalChipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  goalChipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  goalChipTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: SPACING.md,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.emeraldSoft,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: SPACING.md,
  },
  bannerIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  infoText: {
    flex: 1,
    color: COLORS.emerald,
    fontSize: 13,
    lineHeight: 18,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnDisabled: {
    opacity: 0.7,
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  primaryBtnText: {
    color: COLORS.textOnPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  btnIcon: {
    marginLeft: 6,
  },
  switchLink: {
    alignItems: 'center',
    marginTop: SPACING.md,
    paddingVertical: 4,
  },
  switchLinkMuted: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  switchLinkAccent: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.lg,
  },
  footerText: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginLeft: 6,
  },
});
