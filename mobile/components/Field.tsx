import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';

type NativeProps = Omit<TextInputProps, 'style'>;

interface PlainFieldProps extends NativeProps {
  label: string;
  error?: string | null;
  hint?: string;
  containerStyle?: ViewStyle;
  control?: undefined;
  name?: undefined;
}

interface ControlledFieldProps<T extends FieldValues> extends NativeProps {
  label: string;
  error?: string | null;
  hint?: string;
  containerStyle?: ViewStyle;
  control: Control<T>;
  name: Path<T>;
}

type FieldProps<T extends FieldValues> = PlainFieldProps | ControlledFieldProps<T>;

export function Field<T extends FieldValues>(props: FieldProps<T>) {
  const { label, error, hint, containerStyle, control, name, ...rest } = props;
  const [focused, setFocused] = useState(false);

  const shared: NativeProps = {
    placeholderTextColor: colors.textMuted,
    autoCapitalize: rest.autoCapitalize ?? 'none',
    autoCorrect: false,
    ...rest,
    onFocus: (event) => {
      setFocused(true);
      rest.onFocus?.(event);
    },
    onBlur: (event) => {
      setFocused(false);
      rest.onBlur?.(event);
    },
  };

  const inputStyle = [styles.input, focused && styles.inputFocused, error ? styles.inputError : null];

  const shell = (children: React.ReactNode) => (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );

  if (control && name) {
    return (
      <Controller
        control={control}
        name={name}
        render={({ field }) =>
          shell(
            <TextInput
              {...shared}
              {...field}
              // React Native reports typing through onChangeText (a plain string);
              // react-hook-form's generic onChange expects a DOM-style event.
              onChangeText={(text) => field.onChange(text)}
              value={typeof field.value === 'string' ? field.value : ''}
              onBlur={() => {
                field.onBlur();
                setFocused(false);
              }}
              style={inputStyle}
            />,
          )
        }
      />
    );
  }

  return shell(<TextInput {...shared} style={inputStyle} />);
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },
  label: { ...typography.label, color: colors.text, marginBottom: spacing.sm },
  input: {
    minHeight: 56,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    color: colors.charcoal,
    fontFamily: fonts.regular,
    fontSize: 16,
  },
  inputFocused: { borderColor: colors.primary },
  inputError: { borderColor: colors.danger },
  error: { ...typography.caption, color: colors.danger, marginTop: spacing.xs },
  hint: { ...typography.caption, color: colors.textMuted, marginTop: spacing.xs },
});
