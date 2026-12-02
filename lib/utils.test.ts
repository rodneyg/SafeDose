const originalGlobals = new Map(['window', 'document', 'navigator'].map(key =>
  [key, Object.getOwnPropertyDescriptor(global, key)]));


// Mock global variables to simulate different environments
const mockWindow = (userAgent: string = '', platformOS: string = 'web') => {
  // Mock window and navigator
  Object.defineProperty(global, 'window', {
    value: typeof window !== 'undefined' ? window : {},
    writable: true,
    configurable: true,
  });
  
  Object.defineProperty(global, 'document', {
    value: typeof document !== 'undefined' ? document : {},
    writable: true,
    configurable: true,
  });
  
  Object.defineProperty(global, 'navigator', {
    value: {
      userAgent,
    },
    writable: true,
    configurable: true,
  });

  // Mock Platform.OS
  jest.doMock('react-native', () => ({
    Platform: {
      OS: platformOS,
    },
  }));
};

describe('Platform Detection Utils', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    for (const [key, descriptor] of originalGlobals) {
      if (descriptor) Object.defineProperty(global, key, descriptor);
      else delete (global as any)[key];
    }
  });

  describe('isWeb', () => {
    it('should be true when window and document are defined', () => {
      mockWindow();
      expect(require('./utils').isWeb).toBe(true);
    });
  });

  describe('isMobileDevice detection', () => {
    it('should detect Android as mobile', () => {
      mockWindow('Mozilla/5.0 (Linux; Android 10; SM-G960F) AppleWebKit/537.36');
      const { isMobileDevice: androidMobile } = require('./utils');
      expect(androidMobile).toBe(true);
    });

    it('should detect iPhone as mobile', () => {
      mockWindow('Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15');
      const { isMobileDevice: iPhoneMobile } = require('./utils');
      expect(iPhoneMobile).toBe(true);
    });

    it('should detect iPad as mobile', () => {
      mockWindow('Mozilla/5.0 (iPad; CPU OS 14_6 like Mac OS X) AppleWebKit/605.1.15');
      const { isMobileDevice: iPadMobile } = require('./utils');
      expect(iPadMobile).toBe(true);
    });

    it('should match mobile user agents regardless of letter case', () => {
      mockWindow('mozilla/5.0 (ipad; cpu os 14_6 like mac os x) applewebkit/605.1.15');
      const { isMobileDevice: lowerCaseMobile } = require('./utils');
      expect(lowerCaseMobile).toBe(true);
    });

    it('should detect desktop Chrome as not mobile', () => {
      mockWindow('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
      const { isMobileDevice: desktopMobile } = require('./utils');
      expect(desktopMobile).toBe(false);
    });

    it('should detect desktop Safari as not mobile', () => {
      mockWindow('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36');
      const { isMobileDevice: desktopSafari } = require('./utils');
      expect(desktopSafari).toBe(false);
    });
  });

  describe('isMobileWeb', () => {
    it('should be true for mobile device on web platform', () => {
      mockWindow('Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15', 'web');
      const { isMobileWeb: mobileiOS } = require('./utils');
      expect(mobileiOS).toBe(true);
    });

    it('should be true for iPad on web platform', () => {
      mockWindow('Mozilla/5.0 (iPad; CPU OS 14_6 like Mac OS X) AppleWebKit/605.1.15', 'web');
      const { isMobileWeb: iPadWeb } = require('./utils');
      expect(iPadWeb).toBe(true);
    });

    it('should be false for desktop device on web platform', () => {
      mockWindow('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'web');
      const { isMobileWeb: desktopWeb } = require('./utils');
      expect(desktopWeb).toBe(false);
    });

    it('should be false for mobile device on native platform', () => {
      mockWindow('Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X) AppleWebKit/605.1.15', 'ios');
      const { isMobileWeb: nativeiOS } = require('./utils');
      expect(nativeiOS).toBe(false);
    });
  });
});