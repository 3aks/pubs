import { decodeFriend, encodeFriend, friendLink } from '../friends';

const ids = ['osm-n1', 'osm-n2', 'osm-w3'];

describe('friend codes', () => {
  it('round-trips name and ticks through a link', () => {
    const code = encodeFriend({ id: 'abc123', name: 'Siân 🍺' }, { 'osm-n1': '2026-12-01', 'osm-w3': '2026-12-15' });
    const link = friendLink('https://3aks.me', '/pubs', code);
    const f = decodeFriend(link, ids);
    expect(f).toEqual({ id: 'abc123', name: 'Siân 🍺', ticks: { 'osm-n1': '2026-12-01', 'osm-w3': '2026-12-15' } });
  });

  it('rejects other codes', () => {
    expect(() => decodeFriend('CP2.AAAA', ids)).toThrow('friend code');
    expect(() => decodeFriend('https://example.com/#hello', ids)).toThrow('friend code');
  });
});
