import type { CubeAssetKeyName, GridPlane, ToolType } from '../model/types.ts';

export interface UIDictionary {
  readonly header: {
    readonly appTitle: string;
    readonly home: string;
    readonly save: string;
    readonly saveUnavailableTooltip: string;
    readonly exportMenu: string;
    readonly exportJson: string;
    readonly exportGlb: string;
    readonly undo: string;
    readonly redo: string;
    readonly toolGroupLabel: string;
    readonly gridPlaneLabel: string;
    readonly offsetLabel: string;
    readonly decreaseLayerLabel: string;
    readonly increaseLayerLabel: string;
    readonly tools: Record<ToolType, string>;
    readonly planes: Record<GridPlane, string>;
  };
  readonly assetPanel: {
    readonly title: string;
    readonly addAsset: string;
    readonly duplicateAsset: string;
    readonly deleteAsset: string;
    readonly emptyList: string;
    readonly defaultAssetName: (index: number) => string;
    readonly confirmDeleteTitle: string;
    readonly confirmDeleteUsed: (name: string, count: number) => string;
    readonly confirmDeleteAction: string;
    readonly cancelAction: string;
  };
  readonly propertyPanel: {
    readonly title: string;
    readonly collapsePanel: string;
    readonly expandPanel: string;
    readonly noSelection: string;
    readonly nameLabel: string;
    readonly shapeLabel: string;
    readonly shapeCube: string;
    readonly shapePrism: string;
    readonly rotationLabel: string;
    readonly rotationAxes: Record<'x' | 'y' | 'z', string>;
    readonly colorLabel: string;
    readonly colorHexAria: string;
    readonly opacityLabel: string;
    readonly textureLabel: string;
    readonly uploadTexture: string;
    readonly clearTexture: string;
    readonly textureNone: string;
    readonly textureHint: string;
    readonly customKeysLabel: string;
    readonly keyLabels: Record<CubeAssetKeyName, string>;
  };
  readonly layersPanel: {
    readonly tabLabel: string;
    readonly propertiesTabLabel: string;
    readonly addLayer: string;
    readonly dimInactiveLabel: string;
    readonly showLayer: string;
    readonly hideLayer: string;
    readonly moveUp: string;
    readonly moveDown: string;
    readonly deleteLayer: string;
    readonly defaultLayerName: (index: number) => string;
    readonly confirmDeleteTitle: string;
    readonly confirmDeleteUsed: (name: string, count: number) => string;
    readonly confirmDeleteAction: string;
    readonly cancelAction: string;
    readonly cannotDeleteLast: string;
    readonly cannotEditHiddenLayer: string;
    readonly hiddenBadge: string;
  };
  readonly projectListDialog: {
    readonly title: string;
    readonly newProject: string;
    readonly importJson: string;
    readonly loading: string;
    readonly empty: string;
    readonly opfsUnavailable: string;
    readonly openAction: string;
    readonly deleteAction: string;
    readonly closeAction: string;
    readonly sizeLabel: (x: number, y: number, z: number) => string;
    readonly confirmDeleteTitle: string;
    readonly confirmDeleteBody: (name: string) => string;
    readonly confirmDeleteAction: string;
    readonly cancelAction: string;
  };
  readonly saveProjectDialog: {
    readonly title: string;
    readonly nameLabel: string;
    readonly namePlaceholder: string;
    readonly emptyNameError: string;
    readonly saveAction: string;
    readonly cancelAction: string;
  };
  readonly jsonExportDialog: {
    readonly title: string;
    readonly description: string;
    readonly embedTexturesLabel: string;
    readonly embedTexturesHint: string;
    readonly exportAction: string;
    readonly cancelAction: string;
  };
  readonly discardDialog: {
    readonly title: string;
    readonly message: string;
    readonly discardAction: string;
    readonly cancelAction: string;
  };
  readonly newProjectDialog: {
    readonly title: string;
    readonly nameLabel: string;
    readonly namePlaceholder: string;
    readonly sizeHint: string;
    readonly xLabel: string;
    readonly yLabel: string;
    readonly zLabel: string;
    readonly unsavedWarning: string;
    readonly createAction: string;
    readonly cancelAction: string;
    readonly invalidSizeError: string;
    readonly emptyNameError: string;
  };
  readonly viewport: {
    readonly controlsHint: string;
    readonly webglUnavailable: string;
    readonly projectSizeLabel: (x: number, y: number, z: number) => string;
  };
  readonly notifications: {
    readonly regionLabel: string;
    readonly closeLabel: string;
    readonly projectSaved: (name: string) => string;
    readonly projectLoaded: (name: string) => string;
    readonly projectImported: (name: string) => string;
    readonly projectImportedNoOpfs: (name: string) => string;
    readonly missingTexturesWarning: (files: readonly string[]) => string;
    readonly jsonExported: (fileName: string) => string;
    readonly glbExported: (fileName: string) => string;
  };
  readonly errors: {
    readonly emptyTextureFile: string;
    readonly textureTooLarge: string;
    readonly unsupportedTextureFormat: string;
    readonly textureDecodeFailed: string;
    readonly invalidColorHex: string;
    readonly opfsUnavailable: string;
    readonly opfsSaveFailed: string;
    readonly opfsLoadFailed: string;
    readonly opfsDeleteFailed: string;
    readonly jsonInvalidSyntax: string;
    readonly jsonUnsupportedVersion: string;
    readonly jsonInvalidStructure: string;
    readonly jsonInvalidDimensions: string;
    readonly jsonInvalidAsset: string;
    readonly jsonInvalidCubeRef: string;
    readonly jsonInvalidTexture: string;
    readonly glbEmptyMap: string;
    readonly glbExportFailed: string;
  };
}

export const EN_DICTIONARY: UIDictionary = {
  header: {
    appTitle: 'cube-edit',
    home: 'Home',
    save: 'Save',
    saveUnavailableTooltip: 'OPFS storage is unavailable in this browser.',
    exportMenu: 'Export',
    exportJson: 'Export JSON...',
    exportGlb: 'Export GLB',
    undo: 'Undo',
    redo: 'Redo',
    toolGroupLabel: 'Tool',
    gridPlaneLabel: 'Grid Plane',
    offsetLabel: 'Slice',
    decreaseLayerLabel: 'Decrease Slice',
    increaseLayerLabel: 'Increase Slice',
    tools: {
      brush: 'Brush',
      bucket: 'Bucket',
      eraser: 'Eraser',
      pick: 'Pick'
    },
    planes: {
      XZ: 'XZ (Y)',
      XY: 'XY (Z)',
      YZ: 'YZ (X)'
    }
  },
  assetPanel: {
    title: 'Cube Assets',
    addAsset: '+ Add Cube',
    duplicateAsset: 'Duplicate',
    deleteAsset: 'Delete',
    emptyList: 'No cube assets. Click "+ Add Cube" to create one.',
    defaultAssetName: (index: number) => `Cube ${index}`,
    confirmDeleteTitle: 'Delete Cube Asset?',
    confirmDeleteUsed: (name: string, count: number) =>
      `"${name}" is currently used by ${count} placed cube${count === 1 ? '' : 's'} on the map. Deleting this asset will also remove those cubes.`,
    confirmDeleteAction: 'Delete Asset',
    cancelAction: 'Cancel'
  },
  propertyPanel: {
    title: 'Properties',
    collapsePanel: 'Collapse Properties',
    expandPanel: 'Expand Properties',
    noSelection: 'Select a cube asset to edit properties.',
    nameLabel: 'Name',
    shapeLabel: 'Shape',
    shapeCube: 'Cube',
    shapePrism: 'Prism',
    rotationLabel: 'Rotation',
    rotationAxes: { x: 'X', y: 'Y', z: 'Z' },
    colorLabel: 'Color',
    colorHexAria: 'Color Hex Value',
    opacityLabel: 'Opacity',
    textureLabel: 'Texture',
    uploadTexture: 'Upload Image',
    clearTexture: 'Clear',
    textureNone: 'None (Solid color)',
    textureHint: 'PNG, JPEG, or WebP up to 5 MB',
    customKeysLabel: 'Custom Keys',
    keyLabels: {
      key0: 'key0',
      key1: 'key1',
      key2: 'key2',
      key3: 'key3',
      key4: 'key4',
      key5: 'key5'
    }
  },
  layersPanel: {
    tabLabel: 'Layers',
    propertiesTabLabel: 'Properties',
    addLayer: '+ Add Layer',
    dimInactiveLabel: 'Dim inactive layers (60% transparent)',
    showLayer: 'Show layer',
    hideLayer: 'Hide layer',
    moveUp: 'Move layer up',
    moveDown: 'Move layer down',
    deleteLayer: 'Delete',
    defaultLayerName: (index: number) => `Layer ${index}`,
    confirmDeleteTitle: 'Delete Layer?',
    confirmDeleteUsed: (name: string, count: number) =>
      `"${name}" contains ${count} placed cube${count === 1 ? '' : 's'}. Deleting this layer will also remove those cubes.`,
    confirmDeleteAction: 'Delete Layer',
    cancelAction: 'Cancel',
    cannotDeleteLast: 'At least one layer is required.',
    cannotEditHiddenLayer: 'The active layer is hidden. Show it before editing.',
    hiddenBadge: 'Hidden'
  },
  projectListDialog: {
    title: 'Projects',
    newProject: 'New Project',
    importJson: 'Import',
    loading: 'Loading saved projects...',
    empty: 'No saved projects yet. Click "New Project" or "Import" to begin.',
    opfsUnavailable:
      'OPFS local storage is unavailable in this browser context. You can still create new projects, import JSON files, or export JSON/GLB.',
    openAction: 'Open',
    deleteAction: 'Delete',
    closeAction: 'Close',
    sizeLabel: (x: number, y: number, z: number) => `${x} × ${y} × ${z}`,
    confirmDeleteTitle: 'Delete Saved Project?',
    confirmDeleteBody: (name: string) =>
      `Are you sure you want to permanently delete "${name}" from local browser storage?`,
    confirmDeleteAction: 'Delete Project',
    cancelAction: 'Cancel'
  },
  saveProjectDialog: {
    title: 'Save Project',
    nameLabel: 'Project Name',
    namePlaceholder: 'Untitled',
    emptyNameError: 'Enter a project name.',
    saveAction: 'Save',
    cancelAction: 'Cancel'
  },
  jsonExportDialog: {
    title: 'Export JSON',
    description: 'Export the project dimensions, placed cubes, and cube asset properties as JSON.',
    embedTexturesLabel: 'Embed texture data (Base64)',
    embedTexturesHint: 'When unchecked, only texture file names are included in the JSON.',
    exportAction: 'Export JSON',
    cancelAction: 'Cancel'
  },
  discardDialog: {
    title: 'Discard Unsaved Changes?',
    message: 'You have unsaved changes in the current project. Continue and discard those changes?',
    discardAction: 'Discard Changes',
    cancelAction: 'Cancel'
  },
  newProjectDialog: {
    title: 'New Project',
    nameLabel: 'Project Name',
    namePlaceholder: 'Untitled',
    sizeHint: 'Specify integer dimensions between 1 and 64 units.',
    xLabel: 'Width (X)',
    yLabel: 'Height (Y)',
    zLabel: 'Depth (Z)',
    unsavedWarning: 'Current unsaved changes will be lost when creating a new project.',
    createAction: 'Create Project',
    cancelAction: 'Cancel',
    invalidSizeError: 'Enter an integer from 1 to 64.',
    emptyNameError: 'Enter a project name.'
  },
  viewport: {
    controlsHint:
      'Left: Use Tool | Middle or Alt+Left: Rotate | Right or Shift+Middle: Pan | Wheel: Zoom | J/K: Move Slice',
    webglUnavailable: 'WebGPU / WebGL is not supported or is disabled in your browser.',
    projectSizeLabel: (x: number, y: number, z: number) => `Size: ${x} × ${y} × ${z}`
  },
  notifications: {
    regionLabel: 'Notifications',
    closeLabel: 'Close',
    projectSaved: (name: string) => `Saved project "${name}".`,
    projectLoaded: (name: string) => `Loaded project "${name}".`,
    projectImported: (name: string) => `Imported project "${name}".`,
    projectImportedNoOpfs: (name: string) =>
      `Imported "${name}" into memory (OPFS storage is unavailable).`,
    missingTexturesWarning: (files: readonly string[]) =>
      `Texture image data was not embedded; restored as solid color for: ${files.join(', ')}`,
    jsonExported: (fileName: string) => `Exported ${fileName}.`,
    glbExported: (fileName: string) => `Exported ${fileName}.`
  },
  errors: {
    emptyTextureFile: 'The selected texture file is empty.',
    textureTooLarge: 'Texture file size must be 5 MB or less.',
    unsupportedTextureFormat: 'Unsupported image format. Please select a PNG, JPEG, or WebP file.',
    textureDecodeFailed: 'Failed to decode the selected image file.',
    invalidColorHex: 'Color must be a 6-digit hex code (e.g. #4f86f7).',
    opfsUnavailable: 'OPFS local storage is unavailable in this browser.',
    opfsSaveFailed: 'Failed to save the project to OPFS storage.',
    opfsLoadFailed: 'Failed to load the selected project from OPFS storage.',
    opfsDeleteFailed: 'Failed to delete the selected project from OPFS storage.',
    jsonInvalidSyntax: 'The selected file is not valid JSON.',
    jsonUnsupportedVersion: 'Unsupported JSON schema version.',
    jsonInvalidStructure: 'Invalid project JSON structure.',
    jsonInvalidDimensions: 'Invalid project dimensions in JSON (must be integers 1..64).',
    jsonInvalidAsset: 'Invalid cube asset definition in JSON.',
    jsonInvalidCubeRef: 'Invalid cube coordinates or asset reference in JSON.',
    jsonInvalidTexture: 'Failed to decode an embedded texture in JSON.',
    glbEmptyMap: 'Place at least one cube before exporting to GLB.',
    glbExportFailed: 'Failed to generate GLB export.'
  }
};
