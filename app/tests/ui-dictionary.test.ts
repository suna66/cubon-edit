import { describe, expect, it } from 'vitest';
import { EN_DICTIONARY } from '../src/i18n/en.ts';

describe('EN_DICTIONARY (AC-004, NFR-004, CHG-0004)', () => {
  it('provides English labels for Home/Save/Export header actions and dialogs', () => {
    expect(EN_DICTIONARY.header.home).toBe('Home');
    expect(EN_DICTIONARY.header.save).toBe('Save');
    expect(EN_DICTIONARY.header.exportMenu).toBe('Export');
    expect(EN_DICTIONARY.header.exportJson).toBe('Export JSON...');
    expect(EN_DICTIONARY.header.exportGlb).toBe('Export GLB');
    expect(EN_DICTIONARY.projectListDialog.newProject).toBe('New Project');
    expect(EN_DICTIONARY.projectListDialog.importJson).toBe('Import');
    expect(EN_DICTIONARY.propertyPanel.collapsePanel).toBe('Collapse Properties');
    expect(EN_DICTIONARY.propertyPanel.expandPanel).toBe('Expand Properties');
    expect(EN_DICTIONARY.header.tools).toEqual({
      brush: 'Brush',
      bucket: 'Bucket',
      eraser: 'Eraser',
      pick: 'Pick'
    });
  });
});
