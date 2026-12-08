import { Attendee, LayoutElement } from './types';

const departments = [
  { name: '役員 (Executive)', color: 'bg-red-500' },
  { name: '営業 (Sales)', color: 'bg-blue-500' },
  { name: '開発 (Engineering)', color: 'bg-green-500' },
  { name: '人事 (HR)', color: 'bg-yellow-500' },
  { name: 'マーケ (Marketing)', color: 'bg-purple-500' },
];

const lastNames = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本', '井上', '木村', '林', '斎藤', '清水'];
const firstNames = ['大輝', '蓮', '翔太', '健太', '拓海', '陽菜', 'さくら', '美咲', '葵', 'ゆい', '結衣', '結菜', '和真', '悠真', '湊', '陸', '陽菜', 'ひまり', '結愛', '莉子'];

export const mockAttendees: Attendee[] = Array.from({ length: 48 }).map((_, i) => {
  const dept = departments[i % departments.length];
  return {
    id: `attendee-${i + 1}`,
    name: `${lastNames[i % lastNames.length]} ${firstNames[i % firstNames.length]}`,
    department: dept.name,
    color: dept.color,
  };
});

export const initialElements: LayoutElement[] = [
  { id: 'stage-1', type: 'stage', x: 600, y: 100, width: 340, height: 100 },
  { id: 'table-1', type: 'table', x: 400, y: 300, name: 'Table A', seatCount: 8 },
  { id: 'table-2', type: 'table', x: 600, y: 300, name: 'Table B', seatCount: 8 },
  { id: 'table-3', type: 'table', x: 800, y: 300, name: 'Table C', seatCount: 8 },
];
