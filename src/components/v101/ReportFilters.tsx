import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import type { V101ReportDef } from '../../v101/reportsEngine';
import { FilterChip } from './V101UI';
import { PickerSheet } from './V101Sheets';

type Filters = Record<string, string>;

export function ReportFilters({
  report,
  values,
  onChange,
  allChoices,
}: {
  report: V101ReportDef;
  values: Filters;
  onChange: (next: Filters) => void;
  allChoices?: Record<string, string[]>;
}) {
  const [key, setKey] = useState('');
  const column = report.ix?.[key];
  const rowChoices =
    column == null
      ? []
      : [...new Set(report.rows.map(r => String(r[column] ?? '')).filter(Boolean))].sort();
  const cached = key ? allChoices?.[key] : undefined;
  const choices = cached && cached.length > rowChoices.length ? cached : rowChoices;
  const label = (k: string) => report.cols.find(c => c[0] === k)?.[1] || k;

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>
        {report.filters.map(k => (
          <FilterChip
            key={k}
            label={values[k] || label(k)}
            active={!!values[k]}
            chevron
            onPress={() => setKey(k)}
          />
        ))}
        {Object.values(values).some(Boolean) && (
          <FilterChip label="Clear filters" onPress={() => onChange({})} />
        )}
      </ScrollView>
      {!!key && (
        <PickerSheet
          visible
          title={label(key)}
          selected={values[key] || ''}
          options={[{ value: '', label: 'All' }, ...choices.map(v => ({ value: v, label: v }))]}
          onSelect={value => onChange({ ...values, [key]: value })}
          onClose={() => setKey('')}
        />
      )}
    </>
  );
}
