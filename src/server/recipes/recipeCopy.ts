import type { Recipe } from "~/server/shared";

export const createCopy = (recipeId: string, recipe: Recipe) => {
  const { instruction, name, quantity, unit, ungroupedOrder, groups, ingredients } = recipe;
  const groupIdMap = new Map<string, string>();
  const newGroups = groups.map(({ id, name, order }) => {
    const newGroupId = crypto.randomUUID();
    groupIdMap.set(id, newGroupId);
    return {
      id: newGroupId,
      name,
      order,
      recipeId,
    };
  });

  const newIngredients = ingredients.map((ingredient) => ({
    ...ingredient,
    id: crypto.randomUUID(),
    recipeId,
    groupId: ingredient.groupId ? (groupIdMap.get(ingredient.groupId) ?? null) : null,
  }));

  return {
    newRecipe: { name, quantity, unit, instruction, ungroupedOrder, id: recipeId },
    newIngredients,
    newGroups,
  };
};
