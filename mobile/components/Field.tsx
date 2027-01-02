import React from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { colors, radius, spacing, typography } from '@/constants/theme';

type NativeProps = Omit<TextInputProps, 'style'>;

interface PlainFieldProps extends NativeProps {
  label: string;
  error?: string | null;
  containerStyle?: ViewStyle;
  control?: undefined;
  name?: undefined;
}

interface ControlledFieldProps<T extends FieldValues> extends NativeProps {
  label: string;
  error?: string | null;
  containerStyle?: ViewStyle;
  control: Control<T>;
  name: Path<T>;
}

type FieldProps<T extends FieldValues> = PlainFieldProps | ControlledFieldProps<T>;

function FieldShell({
  label,
  error,
  containerStyle,
  children,
}: {
  label: string;
  error?: string | null;
  containerStyle?: ViewStyle;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function inputStyle(error?: string | null) {
  return [styles.input, error && styles.inputError];
}

export function Field<T extends FieldValues>(props: FieldProps<T>) {
  const { label, error, containerStyle, control, name, ...rest } = props;
  const shared: NativeProps = {
    placeholderTextColor: colors.textMuted,
    autoCapitalize: rest.autoCapitalize ?? 'none',
    autoCorrect: false,
    ...rest,
  };

  if (control && name) {
    return (
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <FieldShell label={label} error={error} containerStyle={containerStyle}>
            <TextInput
              {...shared}
              {...field}
              // React Native emits `onChangeText` (a plain string); react-hook-form's
              // generic `onChange` expects a DOM-style event, so the typed text never
              // reached form state on Android/iOS and the field appeared to stay empty.
              onChangeText={(text) => field.onChange(text)}
              value={typeof field.value === 'string' ? field.value : ''}
              onBlur={() => {
                field.onBlur();
              }}
              style={inputStyle(error)}
            />
          </FieldShell>
        )}
      />
    );
  }

  return (
    <FieldShell label={label} error={error} containerStyle={containerStyle}>
      <TextInput {...shared} style={inputStyle(error)} />
    </FieldShell>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },
  label: { ...typography.label, color: colors.text, marginBottom: spacing.sm },
  input: {
    minHeight: 52,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    color: colors.text,
    ...typography.body,
  },
  inputError: { borderColor: colors.danger },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.xs },
});
