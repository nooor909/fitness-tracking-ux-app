import type { Plan, Item } from './workspace';
function createPlan(
  id: string,
  title: string,
  kind: 'diet' | 'workout',
  steps: [string, string][],
): Plan {
  const items: Item[] = steps.map(([name, instructions], i) => ({
    title: name,
    instructions,
    position: i + 1,
    video_url:
      name === 'Wall push-up'
        ? 'https://www.nhs.uk/live-well/exercise/strength-and-flex-exercise-plan-how-to-videos/'
        : undefined,
  }));
  return {
    id,
    title,
    kind,
    workout_items: kind === 'workout' ? items : [],
    nutrition_items: kind === 'diet' ? items : [],
  };
}
export const catalogue = [
  createPlan('starter-movement', 'Movement basics', 'workout', [
    [
      'Easy walk',
      'Choose a comfortable route. Walk at your own pace and finish with an easy cool-down.',
    ],
    [
      'Chair sit-to-stand',
      'Place a stable chair against a wall. Sit tall, stand up slowly, then return to the chair with control.',
    ],
    [
      'Wall push-up',
      'Face a wall with your hands at shoulder height. Bend your elbows slowly and push back to your starting position.',
    ],
  ]),
  createPlan('starter-meals', 'Simple meal ideas', 'diet', [
    [
      'Overnight oats',
      'Stir oats and milk or a dairy-free alternative in a covered container. Refrigerate overnight and top with sliced fruit.',
    ],
    [
      'Chickpea salad',
      'Rinse cooked chickpeas. Toss with diced cucumber, tomato, lemon juice and olive oil.',
    ],
    [
      'Vegetable rice bowl',
      'Cook rice following the package directions. Top with steamed vegetables and cooked beans.',
    ],
  ]),
];
