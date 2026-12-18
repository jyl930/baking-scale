const breadMethod = [
  ["mix", "버터를 제외한 재료를 모두 섞은 뒤 휴지해요.", "rest", 30],
  ["butter", "말랑한 버터를 넣어 잘 섞은 뒤 휴지해요.", "rest", 30],
  ["fold-1", "첫 번째 폴딩을 한 뒤 다음 폴딩까지 기다려요.", "fold", 30],
  ["fold-2", "두 번째 폴딩을 한 뒤 다음 폴딩까지 기다려요.", "fold", 30],
  ["bulk", "세 번째 폴딩 후 반죽을 매끈하게 둥글리고 1차 발효해요.", "ferment", null, "실온"],
  ["bench", "반죽을 3등분하고 둥글린 뒤 벤치타임을 가져요.", "rest", 20],
  ["proof", "식빵틀에 맞게 최종 성형하고 틀에 넣어 2차 발효해요.", "ferment"],
  ["bake", "180°C에서 22–23분 구워요. 22분에 굽기 상태를 확인해요.", "bake", 22, "180°C"],
];

const base = [["levain", "르방", 60], ["flour", "강력분", 300]];
const additions = [["sugar", "설탕", 30], ["salt", "소금", 5], ["yeast", "드라이이스트", 3], ["butter", "말랑한 버터", 30]];

export const breadRecipes = [
  ["bread-milk", "식빵 · 우유", [["milk", "우유", 190]]],
  ["bread-cream", "식빵 · 생크림", [["cream", "생크림", 110], ["water", "물", 100]]],
].map(([id, name, liquids]) => ({
  id, name, category: "bread", count: null,
  ingredients: [...base, ...liquids, ...additions].map(([key, name, grams]) => ({ id: key, name, grams })),
  steps: breadMethod.map(([id, text, timerKind, minutes = null, temperature = ""]) =>
    ({ id, text, timerKind, minutes, temperature })
  ),
}));
