import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { httpRequest } from '../http';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { hostUri: 'localhost:8081' } },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));

const fetchMock = jest.fn<typeof fetch>();
Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: fetchMock });
const previousUrl = process.env.EXPO_PUBLIC_API_URL;
const initialExpoConfig = Constants.expoConfig;

function setPlatform(platform: string) {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: platform });
}

function setMetroHost(hostUri: string) {
  Object.defineProperty(Constants, 'expoConfig', { configurable: true, value: { hostUri } });
}

beforeEach(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  setPlatform('android');
  setMetroHost('localhost:8081');
  fetchMock.mockReset().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => [],
  } as Response);
});

afterEach(() => {
  if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = previousUrl;
  setPlatform('android');
  Object.defineProperty(Constants, 'expoConfig', { configurable: true, value: initialExpoConfig });
});

describe('URL base da API', () => {
  it.each(['localhost:8081', '127.0.0.1:8081', ''])(
    'usa a ponte do emulador Android se o host do Metro for local ou ausente (%s)',
    async hostUri => {
      setMetroHost(hostUri);

      await httpRequest('/me/studies', { method: 'GET' });

      expect(fetchMock).toHaveBeenCalledWith(
        'http://10.0.2.2:3000/me/studies',
        expect.objectContaining({ method: 'GET' }),
      );
    },
  );

  it('mantém o host de rede do Metro para Android e iOS', async () => {
    setMetroHost('192.168.1.42:8081');

    await httpRequest('/me/studies', { method: 'GET' });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://192.168.1.42:3000/me/studies',
      expect.any(Object),
    );

    setPlatform('ios');
    await httpRequest('/me/studies', { method: 'GET' });
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://192.168.1.42:3000/me/studies',
      expect.any(Object),
    );
  });

  it('mantém localhost no navegador', async () => {
    setPlatform('web');

    await httpRequest('/me/studies', { method: 'GET' });

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3000/me/studies',
      expect.any(Object),
    );
  });
});
