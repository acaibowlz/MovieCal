import { describe, expect, it } from 'vitest';
import { checkDistinct, parseUsers } from './allowedUsers';

describe('allowed users', () => {
	it('reads names and emails; none is fine', () => {
		expect(parseUsers('X', 'Hank <Hank@X.com>, Mary Ann <m@x.com>, 小明 <a@x.com>')).toEqual([
			{ key: 'hank', name: 'Hank', email: 'hank@x.com' },
			{ key: 'mary-ann', name: 'Mary Ann', email: 'm@x.com' },
			{ key: '小明', name: '小明', email: 'a@x.com' }
		]);
		expect(parseUsers('X', undefined)).toEqual([]);
		expect(() => parseUsers('X', 'Hank hank@x.com')).toThrow('X: can');
	});

	it('refuses two people who would share an account', () => {
		const check = (list: string) => () => checkDistinct(parseUsers('X', list));
		expect(check('Hank <a@x.com>, Bob <b@x.com>')).not.toThrow();
		expect(check('Hank <a@x.com>, HANK <b@x.com>')).toThrow('taken');
		expect(check('Hank <a@x.com>, Together <b@x.com>')).toThrow('taken');
		expect(check('Hank <a@x.com>, Bob <A@x.com>')).toThrow('twice');
	});
});
