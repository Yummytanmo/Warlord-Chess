// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { redactTelemetryUrl } from '@/lib/telemetry';

describe('统计地址脱敏', () => {
  it.each([
    '/room/ABC123',
    '/room/ABC123/?watch=1',
    location.origin + '/room/abc-123?watch=1#resume=private-token',
  ])('邀请、观战和续局使用同一统计路径，原链接保持不变 (%s)', url => {
    const event = { type: 'pageview', url };
    expect(redactTelemetryUrl(event)).toEqual({ type: 'pageview', url: location.origin + '/room/[id]' });
    expect(event.url).toBe(url);
  });

  it('首页仅保留来源站点和根路径', () => {
    expect(redactTelemetryUrl({ url: '/?room=ABC123#resume=secret' })).toEqual({ url: location.origin + '/' });
  });

  it('延迟发送的性能事件按采集时的页面脱敏，保留指标类型', () => {
    const metric = { type: 'vital', url: location.origin + '/room/ABC123#resume=secret', navigationType: 'reload' };
    expect(redactTelemetryUrl(metric)).toEqual({
      type: 'vital', url: location.origin + '/room/[id]', navigationType: 'reload',
    });
  });

  it.each(['/admin', '/other/ABC123', 'https://other.example/room/ABC123', 'http://['])(
    '不发送后台、未知路径及无效来源 (%s)', url => {
      expect(redactTelemetryUrl({ url })).toBeNull();
    },
  );
});
