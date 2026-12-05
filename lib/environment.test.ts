const mockConstants: { expoConfig?: { extra?: Record<string, unknown> } | null } = {};

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: mockConstants,
}));

import { getCurrentEnvironment, isPreviewEnvironment } from './environment';

describe('environment helpers', () => {
  afterEach(() => {
    delete mockConstants.expoConfig;
  });

  it('returns the configured environment name', () => {
    mockConstants.expoConfig = { extra: { NEXTPUBLIC_ENVIRONMENT: 'preview' } };
    expect(getCurrentEnvironment()).toBe('preview');
    expect(isPreviewEnvironment()).toBe(true);
  });

  it('keeps other configured values and does not treat them as preview', () => {
    mockConstants.expoConfig = { extra: { NEXTPUBLIC_ENVIRONMENT: 'staging' } };
    expect(getCurrentEnvironment()).toBe('staging');
    expect(isPreviewEnvironment()).toBe(false);
  });

  it.each([
    ['expoConfig is missing', undefined],
    ['expoConfig is null', null],
    ['extra is missing', {}],
    ['the variable is missing', { extra: {} }],
    ['the variable is an empty string', { extra: { NEXTPUBLIC_ENVIRONMENT: '' } }],
  ])('defaults to production when %s', (_label, config) => {
    mockConstants.expoConfig = config as typeof mockConstants.expoConfig;
    expect(getCurrentEnvironment()).toBe('production');
    expect(isPreviewEnvironment()).toBe(false);
  });

  it('matches preview exactly, case sensitive', () => {
    mockConstants.expoConfig = { extra: { NEXTPUBLIC_ENVIRONMENT: 'Preview' } };
    expect(isPreviewEnvironment()).toBe(false);
  });
});
