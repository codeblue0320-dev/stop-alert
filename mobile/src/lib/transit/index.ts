import { sampleProvider } from './sample';
import { createTagoProvider } from './tago';
import type { TransitProvider } from './types';

/**
 * 중계 서버 주소. mobile/.env 의 EXPO_PUBLIC_RELAY_URL 로 정한다.
 * 비어 있으면 예시 데이터로 동작한다.
 */
const relayUrl = process.env.EXPO_PUBLIC_RELAY_URL?.trim();

export const usingSampleData = !relayUrl;

export const transit: TransitProvider = relayUrl ? createTagoProvider(relayUrl) : sampleProvider;

export * from './types';
