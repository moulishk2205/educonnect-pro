import React, { useState } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, TextInput,
  TouchableOpacity, Alert, ActivityIndicator, ScrollView,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../lib/api';
import { COLORS, FONTS, SPACING, RADIUS } from '../../constants/theme';
import { Upload, FileText, X, Calendar } from 'lucide-react-native';
import { format, addDays, parse, isValid } from 'date-fns';

// ── Types ──────────────────────────────────────────────────────────────────
interface Props {
  sectionId: string;
  subjectId: string;
  onSuccess?: () => void;
}

// ── Component ──────────────────────────────────────────────────────────────
export default function HomeworkUploadScreen({ sectionId, subjectId, onSuccess }: Props) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  // Simple YYYY-MM-DD text input instead of native DateTimePicker to avoid native module issues
  const [dueDateStr, setDueDateStr] = useState(format(addDays(new Date(), 3), 'yyyy-MM-dd'));
  const [isMandatory, setIsMandatory] = useState(true);
  const [attachedFile, setAttachedFile] = useState<{ name: string; uri: string; type: string } | null>(null);
  const [dateError, setDateError] = useState('');

  const parsedDate = parse(dueDateStr, 'yyyy-MM-dd', new Date());
  const isDateValid = isValid(parsedDate) && parsedDate > new Date();

  // ── Mutation ──────────────────────────────────────────────────────────────
  const { mutate: createHomework, isLoading } = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error('Please enter a homework title.');
      if (!isDateValid) throw new Error('Please enter a valid future date in YYYY-MM-DD format.');

      const res = await apiClient.post('/academic/homework', {
        sectionId,
        subjectId,
        title: title.trim(),
        description: description.trim(),
        dueDate: parsedDate.toISOString(),
        isMandatory,
        isScheduled: false,
      });
      const { homework, uploadUrl, uploadKey } = res.data.data;

      // Upload file attachment to S3 presigned URL
      if (attachedFile && uploadUrl) {
        const fileContent = await fetch(attachedFile.uri);
        const blob = await fileContent.blob();
        await fetch(uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': attachedFile.type ?? 'application/pdf' },
          body: blob,
        });
        // Associate attachment key with homework record
        await apiClient.patch(`/academic/homework/${homework.id}`, { attachmentKey: uploadKey });
      }

      return homework;
    },
    onSuccess: () => {
      Alert.alert('✅ Homework Posted', 'Students have been notified via push notification.');
      qc.invalidateQueries({ queryKey: ['homework', sectionId] });
      setTitle('');
      setDescription('');
      setAttachedFile(null);
      setDueDateStr(format(addDays(new Date(), 3), 'yyyy-MM-dd'));
      onSuccess?.();
    },
    onError: (err: any) => {
      Alert.alert('Error', err.message ?? 'Failed to post homework. Please try again.');
    },
  });

  // ── File picker ───────────────────────────────────────────────────────────
  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*', 'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    setAttachedFile({ name: asset.name, uri: asset.uri, type: asset.mimeType ?? 'application/pdf' });
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.headingText}>Post Homework</Text>
        <Text style={styles.headingSub}>Assignment will be sent to all section students</Text>
      </View>

      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        {/* Title */}
        <Text style={styles.label}>Title *</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Chapter 6 — Coordinate Geometry"
          placeholderTextColor={COLORS.text.muted}
          returnKeyType="next"
        />

        {/* Description */}
        <Text style={styles.label}>Instructions / Description</Text>
        <TextInput
          style={[styles.input, styles.textarea]}
          value={description}
          onChangeText={setDescription}
          placeholder="Solve all exercises on pages 142–145. Show working."
          placeholderTextColor={COLORS.text.muted}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />

        {/* Due Date */}
        <Text style={styles.label}>Due Date (YYYY-MM-DD) *</Text>
        <View style={[styles.input, styles.dateRow]}>
          <Calendar size={16} color={COLORS.primary} />
          <TextInput
            style={styles.dateInput}
            value={dueDateStr}
            onChangeText={(t) => {
              setDueDateStr(t);
              const d = parse(t, 'yyyy-MM-dd', new Date());
              setDateError(!isValid(d) || d <= new Date()
                ? 'Enter a valid future date (YYYY-MM-DD)' : '');
            }}
            placeholder="2026-04-15"
            placeholderTextColor={COLORS.text.muted}
            keyboardType="number-pad"
            maxLength={10}
          />
        </View>
        {!!dateError && <Text style={styles.errorText}>{dateError}</Text>}

        {/* Mandatory toggle */}
        <TouchableOpacity
          style={styles.mandatoryRow}
          onPress={() => setIsMandatory((v) => !v)}
          activeOpacity={0.7}
        >
          <View style={[styles.checkbox, isMandatory && styles.checkboxChecked]}>
            {isMandatory && <Text style={styles.checkboxTick}>✓</Text>}
          </View>
          <Text style={styles.mandatoryLabel}>Mark as Mandatory</Text>
        </TouchableOpacity>

        {/* File attachment */}
        <Text style={styles.label}>Attachment (PDF / Image / Doc — optional)</Text>
        {attachedFile ? (
          <View style={styles.fileCard}>
            <FileText size={18} color={COLORS.primary} />
            <Text style={styles.fileName} numberOfLines={1}>{attachedFile.name}</Text>
            <TouchableOpacity onPress={() => setAttachedFile(null)} hitSlop={8}>
              <X size={16} color={COLORS.danger} />
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={styles.uploadBtn} onPress={pickDocument} activeOpacity={0.7}>
            <Upload size={18} color={COLORS.primary} />
            <Text style={styles.uploadText}>Choose File</Text>
          </TouchableOpacity>
        )}

        {/* Submit */}
        <TouchableOpacity
          style={[styles.submitBtn, (!isDateValid || isLoading) && styles.submitBtnDisabled]}
          onPress={() => createHomework()}
          disabled={!isDateValid || isLoading}
          activeOpacity={0.8}
        >
          {isLoading
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.submitText}>Post Homework & Notify Students</Text>}
        </TouchableOpacity>

        <View style={{ height: SPACING.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.lg,
    backgroundColor: COLORS.primary,
  },
  headingText: { fontSize: FONTS.sizes.xxl, fontWeight: '700', color: '#fff' },
  headingSub: { fontSize: FONTS.sizes.sm, color: 'rgba(255,255,255,0.75)', marginTop: 4 },
  form: { padding: SPACING.xl },
  label: {
    fontSize: FONTS.sizes.sm,
    fontWeight: '600',
    color: COLORS.text.secondary,
    marginTop: SPACING.lg,
    marginBottom: SPACING.xs,
  },
  input: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    fontSize: FONTS.sizes.md,
    color: COLORS.text.primary,
    backgroundColor: COLORS.card,
  },
  textarea: { height: 100 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  dateInput: { flex: 1, fontSize: FONTS.sizes.md, color: COLORS.text.primary },
  errorText: { fontSize: FONTS.sizes.xs, color: COLORS.danger, marginTop: SPACING.xs },
  mandatoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: { backgroundColor: COLORS.primary },
  checkboxTick: { color: '#fff', fontSize: 13, fontWeight: '700' },
  mandatoryLabel: { fontSize: FONTS.sizes.sm, fontWeight: '500', color: COLORS.text.primary },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    backgroundColor: '#E8EEF7',
    borderRadius: RADIUS.md,
  },
  fileName: { flex: 1, fontSize: FONTS.sizes.sm, color: COLORS.primary },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: RADIUS.md,
    borderStyle: 'dashed',
    padding: SPACING.lg,
  },
  uploadText: { color: COLORS.primary, fontSize: FONTS.sizes.sm, fontWeight: '600' },
  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    alignItems: 'center',
    marginTop: SPACING.xl,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  submitBtnDisabled: { opacity: 0.5 },
  submitText: { color: '#fff', fontSize: FONTS.sizes.sm, fontWeight: '700', letterSpacing: 0.3 },
});
