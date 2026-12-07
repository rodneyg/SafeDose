import { deleteAsync } from 'expo-file-system';
import { manipulateAsync } from 'expo-image-manipulator';
import { encode } from 'jpeg-js';
import { readPhotoMetrics } from '../readPhotoMetrics';

jest.mock('expo-file-system', () => ({ deleteAsync: jest.fn(async () => {}) }));
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));

const imageUrl = 'data:image/jpeg;base64,/9j/';

function jpegBase64(width: number, height: number) {
  const data = Buffer.alloc(width * height * 4, 128);
  return encode({ width, height, data }, 100).data.toString('base64');
}

beforeEach(() => jest.clearAllMocks());

describe('native readPhotoMetrics skip guards', () => {
  it.each([
    ['no width', { imageUrl, height: 4_000 }],
    ['no height', { imageUrl, width: 3_000 }],
    ['zero width', { imageUrl, width: 0, height: 4_000 }],
  ])('skips without resizing when the photo has %s', async (_label, photo) => {
    await expect(readPhotoMetrics(photo)).resolves.toBeUndefined();
    expect(manipulateAsync).not.toHaveBeenCalled();
    expect(deleteAsync).not.toHaveBeenCalled();
  });

  it.each([
    ['a very wide strip', 4_000, 30],
    ['a very tall strip', 30, 4_000],
    ['a tiny photo', 2, 2],
  ])('skips without resizing when %s samples below 3 pixels on a side', async (_label, width, height) => {
    await expect(readPhotoMetrics({ imageUrl, width, height })).resolves.toBeUndefined();
    expect(manipulateAsync).not.toHaveBeenCalled();
  });

  it('resizes from imageUrl when the photo has no local uri', async () => {
    (manipulateAsync as jest.Mock).mockResolvedValue({ base64: jpegBase64(3, 3), uri: 'file:///sample.jpg' });

    await expect(readPhotoMetrics({ imageUrl, width: 3, height: 3 })).resolves.toEqual({
      laplacianVariance: 0,
      highlightRatio: 0,
    });
    expect(manipulateAsync).toHaveBeenCalledWith(
      imageUrl, [{ resize: { width: 3, height: 3 } }], { base64: true, compress: 1, format: 'jpeg' },
    );
  });

  it('removes the thumbnail and returns nothing when no base64 comes back', async () => {
    (manipulateAsync as jest.Mock).mockResolvedValue({ uri: 'file:///sample.jpg' });

    await expect(readPhotoMetrics({ imageUrl, width: 300, height: 400 })).resolves.toBeUndefined();
    expect(deleteAsync).toHaveBeenCalledWith('file:///sample.jpg', { idempotent: true });
  });

  it('removes the thumbnail and skips measuring when the decoded sample is under 3 pixels', async () => {
    (manipulateAsync as jest.Mock).mockResolvedValue({ base64: jpegBase64(2, 8), uri: 'file:///sample.jpg' });

    await expect(readPhotoMetrics({ imageUrl, width: 300, height: 400 })).resolves.toBeUndefined();
    expect(deleteAsync).toHaveBeenCalledWith('file:///sample.jpg', { idempotent: true });
  });

  it('still returns metrics when removing the thumbnail fails', async () => {
    (manipulateAsync as jest.Mock).mockResolvedValue({ base64: jpegBase64(4, 4), uri: 'file:///sample.jpg' });
    (deleteAsync as jest.Mock).mockRejectedValueOnce(new Error('disk busy'));

    await expect(readPhotoMetrics({ imageUrl, width: 4, height: 4 })).resolves.toEqual({
      laplacianVariance: 0,
      highlightRatio: 0,
    });
    expect(deleteAsync).toHaveBeenCalledTimes(1);
  });
});
