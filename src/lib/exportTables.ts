import { Alert, Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { printDocument, workbook, type Table } from '../v101/documents';

export async function exportTables(tables: Table[], format: 'pdf' | 'xlsx') {
  try {
    const name = 'Grid_' + tables[0].title.replace(/[^a-z0-9]+/ig, '_').slice(0,64);
    const mimeType = format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (Platform.OS === 'web') {
      if (format === 'pdf') {
        const win = window.open('', '_blank');
        if (!win) throw new Error('Allow pop-ups for print preview.');
        win.document.write(printDocument(tables));
        win.document.close();
        win.print();
      } else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([new Uint8Array(workbook(tables)).buffer], { type: mimeType }));
        link.download = name + '.xlsx';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      }
      return;
    }
    if (!(await isAvailableAsync())) throw new Error('File sharing is unavailable on this device.');
    const file = new File(Paths.cache, name + '_' + Date.now() + '.' + format);
    if (format === 'pdf') {
      const { uri } = await printToFileAsync({ html: printDocument(tables) });
      new File(uri).move(file);
    } else {
      file.create();
      file.write(workbook(tables));
    }
    await shareAsync(file.uri, { mimeType, dialogTitle: tables[0].title });
  } catch (e) {
    Alert.alert('Unable to export', e instanceof Error ? e.message : 'Please try again.');
  }
}
