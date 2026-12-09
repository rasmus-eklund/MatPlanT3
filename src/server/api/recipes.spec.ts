import "~/test/setup-backend";

import { randomUUID } from "crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "~/server/db";
import {
  ingredient,
  items,
  menu,
  recipe,
  recipe_group,
  recipe_ingredient,
  recipe_recipe,
} from "~/server/db/schema";
import { errorMessages } from "~/server/errors";
import type { MeilRecipe, RecipeFormSubmit, UpdateRecipe } from "~/types";
import {
  getRecipeItems,
  insertMenuWithItems,
  insertRecipeGraph,
  resetRecipeTables,
  seedBaseFixtures,
} from "~/test/recipeTestHarness";
import { sideEffects } from "./sideEffects";

const { addToMenu } = await import("./menu");
const { getRecipeBackedItemChanges } = await import("~/server/recipes/recipeMenuItems");
const {
  copyRecipe,
  createRecipe,
  getRecipeById,
  getRecipeDeleteParents: getRecipeDeleteImpact,
  removeRecipe,
  updateRecipe,
} = await import("./recipes");
const { getParentRecipes } = await import("~/server/recipes/recipeGraph");

class RedirectSignal extends Error {
  constructor(readonly location: string) {
    super(`redirect:${location}`);
  }
}

class NotFoundSignal extends Error {
  constructor() {
    super("notFound");
  }
}

const originalSideEffects = { ...sideEffects };

const sideEffectState: {
  redirects: string[];
  notFoundCalls: number;
  searchAdds: MeilRecipe[];
  searchUpdates: MeilRecipe[];
  searchRemovals: string[];
  logs: Array<{ action: string; userId: string }>;
  authorizedUser: { id: string; admin: boolean } | null;
} = {
  redirects: [],
  notFoundCalls: 0,
  searchAdds: [],
  searchUpdates: [],
  searchRemovals: [],
  logs: [],
  authorizedUser: null,
};

const resetSideEffects = () => {
  sideEffectState.redirects = [];
  sideEffectState.notFoundCalls = 0;
  sideEffectState.searchAdds = [];
  sideEffectState.searchUpdates = [];
  sideEffectState.searchRemovals = [];
  sideEffectState.logs = [];
  sideEffectState.authorizedUser = null;
};

const authorizeAs = (user: { id: string }) => {
  sideEffectState.authorizedUser = { id: user.id, admin: false };
};

const captureError = async (action: Promise<unknown>) => {
  try {
    await action;
    return undefined;
  } catch (error: unknown) {
    return error;
  }
};

const expectRedirect = async (action: Promise<unknown>, location: string) => {
  const error = await captureError(action);
  expect(error).toBeInstanceOf(RedirectSignal);
  expect((error as RedirectSignal).location).toBe(location);
  expect(sideEffectState.redirects).toEqual([location]);
};

const expectNotFound = async (action: Promise<unknown>) => {
  const error = await captureError(action);
  expect(error).toBeInstanceOf(NotFoundSignal);
  expect(sideEffectState.notFoundCalls).toBe(1);
};

const defined = <T>(value: T | undefined): T => {
  expect(value).toBeDefined();
  return value as T;
};

const getItemByRecipeIngredientId = async (menuId: string, recipeIngredientId: string) =>
  (await getRecipeItems(menuId)).find((item) => item.recipeIngredientId === recipeIngredientId);

beforeAll(() => {
  sideEffects.revalidatePath = () => undefined;
  sideEffects.redirect = (location: string) => {
    sideEffectState.redirects.push(location);
    throw new RedirectSignal(location);
  };
  sideEffects.notFound = () => {
    sideEffectState.notFoundCalls += 1;
    throw new NotFoundSignal();
  };
  sideEffects.addSearchDocument = async (document: MeilRecipe) => {
    sideEffectState.searchAdds.push(document);
  };
  sideEffects.updateSearchDocument = async (document: MeilRecipe) => {
    sideEffectState.searchUpdates.push(document);
  };
  sideEffects.removeSearchDocument = async (id: string) => {
    sideEffectState.searchRemovals.push(id);
  };
  sideEffects.addLog = async ({ action, userId }) => {
    sideEffectState.logs.push({ action, userId });
  };
  sideEffects.authorize = async () => {
    if (!sideEffectState.authorizedUser) {
      throw new Error("Test did not configure an authorized user");
    }
    return sideEffectState.authorizedUser;
  };
});

afterAll(() => {
  Object.assign(sideEffects, originalSideEffects);
});

beforeEach(async () => {
  resetSideEffects();
  await resetRecipeTables();
});

describe("getRecipeById", () => {
  test("returns nested recipe data in order and sets yours based on the viewer", async () => {
    const fixtures = await seedBaseFixtures();
    const child = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Child Recipe", quantity: 2, unit: "port" },
      groups: [
        {
          name: "Child Group",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.salt.id,
              quantity: 1,
              unit: "tsk",
              order: 0,
            },
          ],
        },
      ],
    });
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Main Recipe" },
      groups: [
        {
          name: "Second Group",
          order: 1,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.pepper.id,
              quantity: 2,
              unit: "krm",
              order: 1,
            },
            {
              ingredientId: fixtures.ingredients.milk.id,
              quantity: 1,
              unit: "dl",
              order: 0,
            },
          ],
        },
        {
          name: "First Group",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 3,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: child.recipe.id, quantity: 1 }],
    });

    authorizeAs(fixtures.user);
    const owned = await getRecipeById({ id: main.recipe.id });
    authorizeAs(fixtures.otherUser);
    const shared = await getRecipeById({ id: main.recipe.id });

    expect(owned.yours).toBe(true);
    expect(shared.yours).toBe(false);
    expect(owned.groups.map((group) => group.name)).toEqual(["First Group", "Second Group"]);
    expect(
      owned.ingredients
        .filter((ingredient) => ingredient.groupId === owned.groups[1]?.id)
        .map((ingredient) => ingredient.order),
    ).toEqual([0, 1]);
    expect(owned.contained).toHaveLength(1);
    expect(owned.contained[0]?.recipeId).toBe(child.recipe.id);
    expect(owned.contained[0]?.quantity).toBe(1);
    expect(owned.contained[0]?.name).toBe("Child Recipe");
    expect(owned.contained[0]?.unit).toBe("port");
  });

  test("throws notFound for missing recipes", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);

    await expectNotFound(
      getRecipeById({
        id: randomUUID(),
      }),
    );
  });
});

describe("getRecipeDeleteImpact", () => {
  test("returns empty parent and child lists when the recipe has no recipe links", async () => {
    const fixtures = await seedBaseFixtures();
    const target = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Standalone Recipe" },
      groups: [],
    });
    authorizeAs(fixtures.user);

    const impact = await getRecipeDeleteImpact({
      id: target.recipe.id,
    });

    expect(impact).toEqual([]);
  });

  test("returns direct owned parent and child recipes", async () => {
    const fixtures = await seedBaseFixtures();
    const child = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Child Recipe" },
      groups: [],
    });
    const target = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Target Recipe" },
      groups: [],
      contained: [{ recipeId: child.recipe.id, quantity: 1 }],
    });
    const parent = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Parent Recipe" },
      groups: [],
      contained: [{ recipeId: target.recipe.id, quantity: 2 }],
    });
    authorizeAs(fixtures.user);

    const impact = await getRecipeDeleteImpact({
      id: target.recipe.id,
    });

    expect(impact).toEqual([{ id: parent.recipe.id, name: "Parent Recipe" }]);
  });

  test("does not expose parent or child recipes owned by another user", async () => {
    const fixtures = await seedBaseFixtures();
    const otherChild = await insertRecipeGraph({
      userId: fixtures.otherUser.id,
      recipe: { name: "Other Child" },
      groups: [],
    });
    const target = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Target Recipe" },
      groups: [],
      contained: [{ recipeId: otherChild.recipe.id, quantity: 1 }],
    });
    await insertRecipeGraph({
      userId: fixtures.otherUser.id,
      recipe: { name: "Other Parent" },
      groups: [],
      contained: [{ recipeId: target.recipe.id, quantity: 1 }],
    });
    authorizeAs(fixtures.user);

    const impact = await getRecipeDeleteImpact({
      id: target.recipe.id,
    });

    expect(impact).toEqual([]);
  });
});

describe("getParentRecipes", () => {
  test("allows shared ancestors through multiple parent branches", async () => {
    const fixtures = await seedBaseFixtures();
    const target = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Target" },
      groups: [],
    });
    const branchA = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Branch A" },
      groups: [],
      contained: [{ recipeId: target.recipe.id, quantity: 1 }],
    });
    const branchB = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Branch B" },
      groups: [],
      contained: [{ recipeId: target.recipe.id, quantity: 1 }],
    });
    const sharedAncestor = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Shared Ancestor" },
      groups: [],
      contained: [
        { recipeId: branchA.recipe.id, quantity: 1 },
        { recipeId: branchB.recipe.id, quantity: 1 },
      ],
    });

    const parentIds = await getParentRecipes(target.recipe.id);
    expect(parentIds.toSorted()).toEqual(
      [branchA.recipe.id, branchB.recipe.id, sharedAncestor.recipe.id].toSorted(),
    );
  });
});

describe("createRecipe", () => {
  test("persists the recipe graph, indexes it, and redirects", async () => {
    const fixtures = await seedBaseFixtures();
    const child = await insertRecipeGraph({
      userId: fixtures.user.id,
      groups: [],
    });

    const recipeId = randomUUID();
    const groupId = randomUUID();
    const payload: RecipeFormSubmit = {
      id: recipeId,
      name: "Lasagna",
      quantity: 6,
      unit: "port",
      instruction: "Layer and bake.",
      isPublic: true,
      ungroupedOrder: 0,
      groups: [
        {
          id: groupId,
          name: "Base",
          order: 0,
          recipeId,
        },
      ],
      ingredients: [
        {
          id: randomUUID(),
          ingredientId: fixtures.ingredients.flour.id,
          recipeId,
          groupId,
          quantity: 2,
          unit: "dl",
          order: 0,
          ingredient: { name: "Flour" },
        },
        {
          id: randomUUID(),
          ingredientId: fixtures.ingredients.milk.id,
          recipeId,
          groupId,
          quantity: 3,
          unit: "dl",
          order: 1,
          ingredient: { name: "Milk" },
        },
      ],
      contained: [{ id: randomUUID(), recipeId: child.recipe.id, quantity: 2 }],
    };

    authorizeAs(fixtures.user);
    await expectRedirect(createRecipe(payload), `/recipes/${recipeId}`);

    const created = await db.query.recipe.findFirst({
      where: eq(recipe.id, recipeId),
      with: {
        groups: true,
        ingredients: true,
        contained: true,
      },
    });

    expect(created).toBeTruthy();
    expect(created?.groups).toHaveLength(1);
    expect(created?.ingredients).toHaveLength(2);
    expect(created?.contained).toEqual([
      expect.objectContaining({ recipeId: child.recipe.id, quantity: 2 }),
    ]);
    expect(sideEffectState.searchAdds).toEqual([
      {
        id: recipeId,
        name: "Lasagna",
        quantity: 6,
        unit: "port",
        ingredients: ["Flour", "Milk"],
        isPublic: true,
        userId: fixtures.user.id,
      },
    ]);
  });
});

describe("updateRecipe", () => {
  test("saves direct ingredient edits, reorder changes, and scaled menu items without a full resync", async () => {
    const fixtures = await seedBaseFixtures();
    const cuminId = randomUUID();
    await db.insert(ingredient).values({
      id: cuminId,
      name: "Cumin",
      categoryId: fixtures.category.id,
      subcategoryId: fixtures.subcategory.id,
    });

    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: {
        name: "Weeknight Soup",
        quantity: 4,
        unit: "port",
        instruction: "Old instructions",
      },
      groups: [
        {
          name: "Group A",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 2,
              unit: "dl",
              order: 0,
            },
            {
              ingredientId: fixtures.ingredients.milk.id,
              quantity: 1,
              unit: "dl",
              order: 1,
            },
          ],
        },
        {
          name: "Group B",
          order: 1,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.salt.id,
              quantity: 1,
              unit: "tsk",
              order: 0,
            },
            {
              ingredientId: fixtures.ingredients.butter.id,
              quantity: 3,
              unit: "msk",
              order: 1,
            },
          ],
        },
      ],
    });

    const menuRow = await insertMenuWithItems({
      userId: fixtures.user.id,
      recipeId: main.recipe.id,
      quantity: 2,
      itemRows: main.ingredients.map((ing) => ({
        ingredientId: ing.ingredientId,
        recipeIngredientId: ing.id,
        quantity: ing.quantity / 2,
        unit: ing.unit,
      })),
    });

    const [flour, milk, _, butter] = main.ingredients;
    const addedIngredientId = randomUUID();

    const payload: UpdateRecipe = {
      recipe: {
        id: main.recipe.id,
        name: "Weeknight Soup Deluxe",
        quantity: 4,
        unit: "port",
        instruction: "Updated instructions",
        isPublic: true,
        ungroupedOrder: 0,
      },
      groups: { edited: [], removed: [], added: [] },
      ingredients: {
        edited: [
          {
            id: flour!.id,
            groupId: flour!.groupId,
            ingredientId: fixtures.ingredients.tomato.id,
            quantity: 3,
            unit: "msk",
            order: 0,
          },
          {
            id: butter!.id,
            groupId: butter!.groupId,
            ingredientId: butter!.ingredientId,
            quantity: butter!.quantity,
            unit: butter!.unit,
            order: 2,
          },
        ],
        removed: [],
        added: [
          {
            id: addedIngredientId,
            groupId: main.groups[1]!.id,
            ingredientId: cuminId,
            quantity: 4,
            unit: "tsk",
            order: 1,
          },
        ],
      },
      contained: { edited: [], removed: [], added: [] },
    };

    authorizeAs(fixtures.user);
    await expectRedirect(updateRecipe(payload), `/recipes/${main.recipe.id}`);

    const updatedRecipeRow = await db.query.recipe.findFirst({
      where: eq(recipe.id, main.recipe.id),
    });
    const updatedGroups = await db.query.recipe_group.findMany({
      where: eq(recipe_group.recipeId, main.recipe.id),
      orderBy: (g, { asc }) => [asc(g.order)],
    });
    const updatedIngredients = await db.query.recipe_ingredient.findMany({
      where: inArray(
        recipe_ingredient.groupId,
        updatedGroups.map((g) => g.id),
      ),
      orderBy: (ing, { asc }) => [asc(ing.groupId), asc(ing.order)],
    });
    const updatedItems = await getRecipeItems(menuRow.id);

    const groupOrderById = new Map(updatedGroups.map((g) => [g.id, g.order]));
    const sortedIngredients = [...updatedIngredients].sort((a, b) => {
      const aGroupOrder = a.groupId
        ? (groupOrderById.get(a.groupId) ?? 0)
        : (updatedRecipeRow?.ungroupedOrder ?? 0);
      const bGroupOrder = b.groupId
        ? (groupOrderById.get(b.groupId) ?? 0)
        : (updatedRecipeRow?.ungroupedOrder ?? 0);
      const gDiff = aGroupOrder - bGroupOrder;
      return gDiff !== 0 ? gDiff : a.order - b.order;
    });

    expect(updatedRecipeRow).toMatchObject({
      name: "Weeknight Soup Deluxe",
      instruction: "Updated instructions",
      isPublic: true,
    });
    expect(updatedGroups.map((g) => g.name)).toEqual(["Group A", "Group B"]);
    expect(
      sortedIngredients.map((row) => ({
        groupId: row.groupId,
        ingredientId: row.ingredientId,
        order: row.order,
        quantity: row.quantity,
        unit: row.unit,
      })),
    ).toEqual([
      {
        groupId: main.groups[0]!.id,
        ingredientId: fixtures.ingredients.tomato.id,
        order: 0,
        quantity: 3,
        unit: "msk",
      },
      {
        groupId: main.groups[0]!.id,
        ingredientId: fixtures.ingredients.milk.id,
        order: 1,
        quantity: 1,
        unit: "dl",
      },
      {
        groupId: main.groups[1]!.id,
        ingredientId: fixtures.ingredients.salt.id,
        order: 0,
        quantity: 1,
        unit: "tsk",
      },
      {
        groupId: main.groups[1]!.id,
        ingredientId: cuminId,
        order: 1,
        quantity: 4,
        unit: "tsk",
      },
      {
        groupId: main.groups[1]!.id,
        ingredientId: fixtures.ingredients.butter.id,
        order: 2,
        quantity: 3,
        unit: "msk",
      },
    ]);

    const getItem = (recipeIngredientId: string) =>
      defined(updatedItems.find((item) => item.recipeIngredientId === recipeIngredientId));

    expect(updatedItems).toHaveLength(5);
    expect(getItem(flour!.id)).toMatchObject({
      quantity: 1.5,
      unit: "msk",
      ingredientId: fixtures.ingredients.tomato.id,
    });
    expect(getItem(butter!.id)).toMatchObject({
      quantity: 1.5,
      unit: "msk",
      ingredientId: butter!.ingredientId,
    });
    expect(getItem(addedIngredientId)).toMatchObject({
      quantity: 2,
      unit: "tsk",
      ingredientId: cuminId,
    });
    expect(getItem(milk!.id)).toMatchObject({
      quantity: 0.5,
      unit: "dl",
      ingredientId: fixtures.ingredients.milk.id,
    });

    expect(sideEffectState.searchUpdates).toHaveLength(1);
    expect(sideEffectState.searchUpdates[0]?.id).toBe(main.recipe.id);
    expect(sideEffectState.searchUpdates[0]?.ingredients.toSorted()).toEqual([
      "Butter",
      "Cumin",
      "Milk",
      "Salt",
      "Tomato",
    ]);
  });

  test("updates fields, groups, ingredients, linked items, and parent menu additions without contained resync", async () => {
    const fixtures = await seedBaseFixtures();
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: {
        name: "Soup",
        quantity: 4,
        unit: "port",
        instruction: "Old instructions",
      },
      groups: [
        {
          name: "Editable",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 2,
              unit: "dl",
              order: 0,
            },
          ],
        },
        {
          name: "Remove Me",
          order: 1,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.butter.id,
              quantity: 1,
              unit: "msk",
              order: 0,
            },
          ],
        },
      ],
    });
    const parent = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Dinner" },
      groups: [
        {
          name: "Parent",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.egg.id,
              quantity: 1,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: main.recipe.id, quantity: 1 }],
    });

    const editableIngredient = main.ingredients[0]!;
    const removedIngredient = main.ingredients[1]!;
    const editableGroup = main.groups[0]!;
    const removedGroup = main.groups[1]!;
    const mainMenu = await insertMenuWithItems({
      userId: fixtures.user.id,
      recipeId: main.recipe.id,
      quantity: 1,
      itemRows: [
        {
          ingredientId: editableIngredient.ingredientId,
          recipeIngredientId: editableIngredient.id,
          quantity: editableIngredient.quantity,
          unit: editableIngredient.unit,
        },
        {
          ingredientId: removedIngredient.ingredientId,
          recipeIngredientId: removedIngredient.id,
          quantity: removedIngredient.quantity,
          unit: removedIngredient.unit,
        },
      ],
    });
    const parentMenu = await insertMenuWithItems({
      userId: fixtures.user.id,
      recipeId: parent.recipe.id,
      quantity: 1,
      itemRows: [
        {
          ingredientId: editableIngredient.ingredientId,
          recipeIngredientId: editableIngredient.id,
          quantity: editableIngredient.quantity,
          unit: editableIngredient.unit,
        },
        {
          ingredientId: removedIngredient.ingredientId,
          recipeIngredientId: removedIngredient.id,
          quantity: removedIngredient.quantity,
          unit: removedIngredient.unit,
        },
      ],
    });

    const addedGroupId = randomUUID();
    const addedSaltIngredientId = randomUUID();
    const addedEggIngredientId = randomUUID();
    const payload: UpdateRecipe = {
      recipe: {
        id: main.recipe.id,
        name: "Soup Deluxe",
        quantity: 4,
        unit: "port",
        instruction: "New instructions",
        isPublic: true,
        ungroupedOrder: 0,
      },
      groups: {
        edited: [{ id: editableGroup.id, name: "Editable Updated", order: 1 }],
        removed: [removedGroup.id],
        added: [{ id: addedGroupId, name: "Sauce", order: 0 }],
      },
      ingredients: {
        edited: [
          {
            id: editableIngredient.id,
            quantity: 3,
            unit: "msk",
            order: 1,
            groupId: editableGroup.id,
            ingredientId: fixtures.ingredients.pepper.id,
          },
        ],
        removed: [removedIngredient.id],
        added: [
          {
            id: addedSaltIngredientId,
            quantity: 0.5,
            unit: "tsk",
            order: 2,
            groupId: editableGroup.id,
            ingredientId: fixtures.ingredients.salt.id,
          },
          {
            id: addedEggIngredientId,
            quantity: 2,
            unit: "st",
            order: 0,
            groupId: addedGroupId,
            ingredientId: fixtures.ingredients.egg.id,
          },
        ],
      },
      contained: { edited: [], removed: [], added: [] },
    };

    authorizeAs(fixtures.user);
    await expectRedirect(updateRecipe(payload), `/recipes/${main.recipe.id}`);

    const updatedRecipeRow = await db.query.recipe.findFirst({
      where: eq(recipe.id, main.recipe.id),
    });
    const updatedGroups = await db.query.recipe_group.findMany({
      where: eq(recipe_group.recipeId, main.recipe.id),
      orderBy: (group, { asc }) => [asc(group.order)],
    });
    const updatedIngredients = await db.query.recipe_ingredient.findMany({
      where: inArray(
        recipe_ingredient.groupId,
        updatedGroups.map((group) => group.id),
      ),
      orderBy: (ingredientRow, { asc }) => [asc(ingredientRow.order)],
    });
    const editedItems = await db.query.items.findMany({
      where: eq(items.recipeIngredientId, editableIngredient.id),
      orderBy: (item, { asc }) => [asc(item.menuId)],
    });
    const removedItems = await db.query.items.findMany({
      where: eq(items.recipeIngredientId, removedIngredient.id),
    });
    const mainMenuItems = await getRecipeItems(mainMenu.id);
    const parentMenuItems = await getRecipeItems(parentMenu.id);

    expect(updatedRecipeRow?.name).toBe("Soup Deluxe");
    expect(updatedRecipeRow?.quantity).toBe(4);
    expect(updatedRecipeRow?.unit).toBe("port");
    expect(updatedRecipeRow?.instruction).toBe("New instructions");
    expect(updatedRecipeRow?.isPublic).toBe(true);
    expect(updatedGroups.map((group) => group.name)).toEqual(["Sauce", "Editable Updated"]);
    expect(updatedIngredients).toHaveLength(3);
    expect(editedItems).toHaveLength(2);
    expect(editedItems.map((item) => item.quantity).sort((a, b) => a - b)).toEqual([3, 3]);
    expect(editedItems.every((item) => item.unit === "msk")).toBe(true);
    expect(editedItems.every((item) => item.ingredientId === fixtures.ingredients.pepper.id)).toBe(
      true,
    );
    expect(removedItems).toHaveLength(0);
    const addedIngredientIds = new Set<string>([addedSaltIngredientId, addedEggIngredientId]);
    expect(
      mainMenuItems.filter(
        (item) =>
          item.recipeIngredientId !== null && addedIngredientIds.has(item.recipeIngredientId),
      ),
    ).toHaveLength(2);
    expect(
      parentMenuItems.filter(
        (item) =>
          item.recipeIngredientId !== null && addedIngredientIds.has(item.recipeIngredientId),
      ),
    ).toHaveLength(2);
    expect(sideEffectState.searchUpdates).toHaveLength(1);
    expect(sideEffectState.searchUpdates[0]?.id).toBe(main.recipe.id);
    expect(sideEffectState.searchUpdates[0]?.name).toBe("Soup Deluxe");
    const updatedSearchIngredients = sideEffectState.searchUpdates[0]?.ingredients;
    expect(updatedSearchIngredients).toBeDefined();
    expect(updatedSearchIngredients?.includes("Pepper")).toBe(true);
    expect(updatedSearchIngredients?.includes("Salt")).toBe(true);
    expect(updatedSearchIngredients?.includes("Egg")).toBe(true);
  });

  test("rescales linked menu items when contained recipes change", async () => {
    const fixtures = await seedBaseFixtures();
    const child = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Sauce" },
      groups: [
        {
          name: "Child",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.salt.id,
              quantity: 1,
              unit: "tsk",
              order: 0,
            },
          ],
        },
      ],
    });
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Pasta", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Main",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.milk.id,
              quantity: 1,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: child.recipe.id, quantity: 1 }],
    });
    const parent = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Dinner", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Parent",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 1,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: main.recipe.id, quantity: 1 }],
    });

    const childIngredient = child.ingredients[0]!;
    const mainIngredient = main.ingredients[0]!;
    const parentIngredient = parent.ingredients[0]!;
    const childRelation = main.contained[0]!;

    const mainMenu = await insertMenuWithItems({
      userId: fixtures.user.id,
      recipeId: main.recipe.id,
      itemRows: [
        {
          ingredientId: mainIngredient.ingredientId,
          recipeIngredientId: mainIngredient.id,
          quantity: 1,
          unit: "dl",
        },
        {
          ingredientId: childIngredient.ingredientId,
          recipeIngredientId: childIngredient.id,
          quantity: 1,
          unit: "tsk",
        },
      ],
    });
    const parentMenu = await insertMenuWithItems({
      userId: fixtures.user.id,
      recipeId: parent.recipe.id,
      itemRows: [
        {
          ingredientId: parentIngredient.ingredientId,
          recipeIngredientId: parentIngredient.id,
          quantity: 1,
          unit: "dl",
        },
        {
          ingredientId: mainIngredient.ingredientId,
          recipeIngredientId: mainIngredient.id,
          quantity: 1,
          unit: "dl",
        },
        {
          ingredientId: childIngredient.ingredientId,
          recipeIngredientId: childIngredient.id,
          quantity: 1,
          unit: "tsk",
        },
      ],
    });

    const payload: UpdateRecipe = {
      recipe: {
        id: main.recipe.id,
        name: "Pasta",
        quantity: 1,
        unit: "port",
        instruction: main.recipe.instruction,
        isPublic: false,
        ungroupedOrder: 0,
      },
      groups: { edited: [], removed: [], added: [] },
      ingredients: { edited: [], removed: [], added: [] },
      contained: {
        edited: [
          {
            id: childRelation.id,
            recipeId: child.recipe.id,
            quantity: 2,
          },
        ],
        removed: [],
        added: [],
      },
    };

    authorizeAs(fixtures.user);
    await expectRedirect(updateRecipe(payload), `/recipes/${main.recipe.id}`);

    const mainMenuItems = await getRecipeItems(mainMenu.id);
    const parentMenuItems = await getRecipeItems(parentMenu.id);
    const mainChildItem = mainMenuItems.find(
      (item) => item.recipeIngredientId === childIngredient.id,
    );
    const parentChildItem = parentMenuItems.find(
      (item) => item.recipeIngredientId === childIngredient.id,
    );
    const mainOwnItem = mainMenuItems.find((item) => item.recipeIngredientId === mainIngredient.id);
    const parentOwnItem = parentMenuItems.find(
      (item) => item.recipeIngredientId === parentIngredient.id,
    );

    expect(mainMenuItems).toHaveLength(2);
    expect(parentMenuItems).toHaveLength(3);
    expect(mainChildItem?.quantity).toBe(0.5);
    expect(parentChildItem?.quantity).toBe(0.5);
    expect(mainOwnItem?.quantity).toBe(1);
    expect(parentOwnItem?.quantity).toBe(1);
    expect(sideEffectState.searchUpdates).toHaveLength(1);
    expect(sideEffectState.searchUpdates[0]?.id).toBe(main.recipe.id);
    expect(sideEffectState.searchUpdates[0]?.ingredients).toEqual(["Milk"]);
  });

  test("resyncs direct and ancestor menu rows when a child quantity changes", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);
    const child = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Recipe B", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Child",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.tomato.id,
              quantity: 2,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
    });
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Recipe A", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Main",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.egg.id,
              quantity: 1,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: child.recipe.id, quantity: 1 }],
    });
    const parent = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Recipe C", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Parent",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 3,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: main.recipe.id, quantity: 1 }],
    });

    await addToMenu({
      id: main.recipe.id,
    });
    await addToMenu({
      id: parent.recipe.id,
    });

    const mainMenu = defined(
      await db.query.menu.findFirst({
        where: eq(menu.recipeId, main.recipe.id),
      }),
    );
    const parentMenu = defined(
      await db.query.menu.findFirst({
        where: eq(menu.recipeId, parent.recipe.id),
      }),
    );
    const childRelation = main.contained[0]!;
    const childIngredient = child.ingredients[0]!;

    expect((await getItemByRecipeIngredientId(mainMenu.id, childIngredient.id))?.quantity).toBe(2);
    expect((await getItemByRecipeIngredientId(parentMenu.id, childIngredient.id))?.quantity).toBe(
      2,
    );

    await expectRedirect(
      updateRecipe({
        recipe: {
          id: main.recipe.id,
          name: main.recipe.name,
          quantity: main.recipe.quantity,
          unit: main.recipe.unit,
          instruction: main.recipe.instruction,
          isPublic: main.recipe.isPublic,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [], added: [] },
        ingredients: { edited: [], removed: [], added: [] },
        contained: {
          edited: [
            {
              id: childRelation.id,
              recipeId: child.recipe.id,
              quantity: 2,
            },
          ],
          removed: [],
          added: [],
        },
      }),
      `/recipes/${main.recipe.id}`,
    );

    expect((await getItemByRecipeIngredientId(mainMenu.id, childIngredient.id))?.quantity).toBe(4);
    expect((await getItemByRecipeIngredientId(parentMenu.id, childIngredient.id))?.quantity).toBe(
      4,
    );
  });

  test("plans only the changed menu child item update for the minimal parent-child quantity edit", () => {
    const parentRecipeIngredientId = randomUUID();
    const childRecipeIngredientId = randomUUID();
    const parentIngredientId = randomUUID();
    const childIngredientId = randomUUID();
    const unchangedParentItemId = randomUUID();
    const changedChildItemId = randomUUID();

    const changes = getRecipeBackedItemChanges({
      expectedItems: [
        {
          recipeIngredientId: parentRecipeIngredientId,
          ingredientId: parentIngredientId,
          quantity: 1,
          unit: "dl",
        },
        {
          recipeIngredientId: childRecipeIngredientId,
          ingredientId: childIngredientId,
          quantity: 2,
          unit: "st",
        },
      ],
      existingItems: [
        {
          id: unchangedParentItemId,
          recipeIngredientId: parentRecipeIngredientId,
          ingredientId: parentIngredientId,
          quantity: 1,
          unit: "dl",
        },
        {
          id: changedChildItemId,
          recipeIngredientId: childRecipeIngredientId,
          ingredientId: childIngredientId,
          quantity: 1,
          unit: "st",
        },
      ],
    });

    expect(changes.updates).toEqual([
      {
        id: changedChildItemId,
        ingredientId: childIngredientId,
        quantity: 2,
        unit: "st",
      },
    ]);
    expect(changes.inserts).toEqual([]);
    expect(changes.deleteIds).toEqual([]);
  });

  test("uses the minimal recipe graph traversal when a menu parent child quantity changes", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);
    const child = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Recipe Child", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Child",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.tomato.id,
              quantity: 1,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
    });
    const parent = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Recipe Parent", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Parent",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 1,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: child.recipe.id, quantity: 1 }],
    });

    await addToMenu({ id: parent.recipe.id });

    const parentMenu = defined(
      await db.query.menu.findFirst({
        where: eq(menu.recipeId, parent.recipe.id),
      }),
    );
    const childRelation = parent.contained[0]!;
    const childIngredient = child.ingredients[0]!;
    const parentIngredient = parent.ingredients[0]!;

    expect((await getItemByRecipeIngredientId(parentMenu.id, childIngredient.id))?.quantity).toBe(
      1,
    );

    const recipeLoads = spyOn(db.query.recipe, "findFirst");
    const menuLookups = spyOn(db.query.menu, "findMany");

    try {
      await expectRedirect(
        updateRecipe({
          recipe: {
            id: parent.recipe.id,
            name: parent.recipe.name,
            quantity: parent.recipe.quantity,
            unit: parent.recipe.unit,
            instruction: parent.recipe.instruction,
            isPublic: parent.recipe.isPublic,
            ungroupedOrder: 0,
          },
          groups: { edited: [], removed: [], added: [] },
          ingredients: { edited: [], removed: [], added: [] },
          contained: {
            edited: [
              {
                id: childRelation.id,
                recipeId: child.recipe.id,
                quantity: 2,
              },
            ],
            removed: [],
            added: [],
          },
        }),
        `/recipes/${parent.recipe.id}`,
      );

      expect(recipeLoads.mock.calls).toHaveLength(2);
      expect(menuLookups.mock.calls).toHaveLength(1);
    } finally {
      recipeLoads.mockRestore();
      menuLookups.mockRestore();
    }

    expect((await getItemByRecipeIngredientId(parentMenu.id, parentIngredient.id))?.quantity).toBe(
      1,
    );
    expect((await getItemByRecipeIngredientId(parentMenu.id, childIngredient.id))?.quantity).toBe(
      2,
    );
  });

  test("adds and removes child-derived items during contained recipe resync", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);
    const child = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Topping", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Child",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.cheese.id,
              quantity: 2,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
    });
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Base", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Main",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 1,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
    });

    await addToMenu({
      id: main.recipe.id,
    });

    const menuRow = defined(
      await db.query.menu.findFirst({
        where: eq(menu.recipeId, main.recipe.id),
      }),
    );
    const childLinkId = randomUUID();

    authorizeAs(fixtures.user);
    await expectRedirect(
      updateRecipe({
        recipe: {
          id: main.recipe.id,
          name: main.recipe.name,
          quantity: main.recipe.quantity,
          unit: main.recipe.unit,
          instruction: main.recipe.instruction,
          isPublic: main.recipe.isPublic,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [], added: [] },
        ingredients: { edited: [], removed: [], added: [] },
        contained: {
          edited: [],
          removed: [],
          added: [{ id: childLinkId, recipeId: child.recipe.id, quantity: 1 }],
        },
      }),
      `/recipes/${main.recipe.id}`,
    );

    expect(
      (await getItemByRecipeIngredientId(menuRow.id, child.ingredients[0]!.id))?.quantity,
    ).toBe(2);
    resetSideEffects();
    authorizeAs(fixtures.user);

    await expectRedirect(
      updateRecipe({
        recipe: {
          id: main.recipe.id,
          name: main.recipe.name,
          quantity: main.recipe.quantity,
          unit: main.recipe.unit,
          instruction: main.recipe.instruction,
          isPublic: main.recipe.isPublic,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [], added: [] },
        ingredients: { edited: [], removed: [], added: [] },
        contained: {
          edited: [],
          removed: [childLinkId],
          added: [],
        },
      }),
      `/recipes/${main.recipe.id}`,
    );

    expect(await getItemByRecipeIngredientId(menuRow.id, child.ingredients[0]!.id)).toBeUndefined();
  });

  test("rejects adding the recipe itself as a child recipe", async () => {
    const fixtures = await seedBaseFixtures();
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Main" },
      groups: [],
    });

    authorizeAs(fixtures.user);
    expect(
      updateRecipe({
        recipe: {
          id: main.recipe.id,
          name: main.recipe.name,
          quantity: main.recipe.quantity,
          unit: main.recipe.unit,
          instruction: main.recipe.instruction,
          isPublic: main.recipe.isPublic,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [], added: [] },
        ingredients: { edited: [], removed: [], added: [] },
        contained: {
          edited: [],
          removed: [],
          added: [{ id: randomUUID(), recipeId: main.recipe.id, quantity: 1 }],
        },
      }),
    ).rejects.toThrow(errorMessages.CIRCULARREF);
  });

  test("allows adding a child recipe with a shared descendant through multiple branches", async () => {
    const fixtures = await seedBaseFixtures();
    const target = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Target" },
      groups: [],
    });
    const sharedDescendant = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Shared Descendant" },
      groups: [],
    });
    const branchA = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Branch A" },
      groups: [],
      contained: [{ recipeId: sharedDescendant.recipe.id, quantity: 1 }],
    });
    const branchB = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Branch B" },
      groups: [],
      contained: [{ recipeId: sharedDescendant.recipe.id, quantity: 1 }],
    });
    const candidate = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Candidate" },
      groups: [],
      contained: [
        { recipeId: branchA.recipe.id, quantity: 1 },
        { recipeId: branchB.recipe.id, quantity: 1 },
      ],
    });
    const childLinkId = randomUUID();

    authorizeAs(fixtures.user);
    await expectRedirect(
      updateRecipe({
        recipe: {
          id: target.recipe.id,
          name: target.recipe.name,
          quantity: target.recipe.quantity,
          unit: target.recipe.unit,
          instruction: target.recipe.instruction,
          isPublic: target.recipe.isPublic,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [], added: [] },
        ingredients: { edited: [], removed: [], added: [] },
        contained: {
          edited: [],
          removed: [],
          added: [{ id: childLinkId, recipeId: candidate.recipe.id, quantity: 1 }],
        },
      }),
      `/recipes/${target.recipe.id}`,
    );

    const childLink = await db.query.recipe_recipe.findFirst({
      where: eq(recipe_recipe.id, childLinkId),
    });
    expect(childLink?.containerId).toBe(target.recipe.id);
    expect(childLink?.recipeId).toBe(candidate.recipe.id);
  });

  test("rescales existing menu items when only the recipe base quantity changes", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Omelette", quantity: 2, unit: "port" },
      groups: [
        {
          name: "Main",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.egg.id,
              quantity: 2,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
    });

    await addToMenu({
      id: main.recipe.id,
    });

    const menuRow = defined(
      await db.query.menu.findFirst({
        where: eq(menu.recipeId, main.recipe.id),
      }),
    );

    expect((await getItemByRecipeIngredientId(menuRow.id, main.ingredients[0]!.id))?.quantity).toBe(
      2,
    );

    await expectRedirect(
      updateRecipe({
        recipe: {
          id: main.recipe.id,
          name: main.recipe.name,
          quantity: 4,
          unit: main.recipe.unit,
          instruction: main.recipe.instruction,
          isPublic: main.recipe.isPublic,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [], added: [] },
        ingredients: { edited: [], removed: [], added: [] },
        contained: { edited: [], removed: [], added: [] },
      }),
      `/recipes/${main.recipe.id}`,
    );

    expect((await getItemByRecipeIngredientId(menuRow.id, main.ingredients[0]!.id))?.quantity).toBe(
      1,
    );
  });

  test("rescales edited ingredient quantity and unit for differently scaled menu rows", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Soup", quantity: 2, unit: "port" },
      groups: [
        {
          name: "Main",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 2,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
    });

    await addToMenu({
      id: main.recipe.id,
      quantity: 2,
    });
    await addToMenu({
      id: main.recipe.id,
      quantity: 6,
    });

    const menuRows = await db.query.menu.findMany({
      where: eq(menu.recipeId, main.recipe.id),
      orderBy: (menuRow, { asc }) => [asc(menuRow.quantity)],
    });
    const baseMenu = defined(menuRows[0]);
    const scaledMenu = defined(menuRows[1]);
    const editedIngredient = main.ingredients[0]!;

    await expectRedirect(
      updateRecipe({
        recipe: {
          id: main.recipe.id,
          name: main.recipe.name,
          quantity: main.recipe.quantity,
          unit: main.recipe.unit,
          instruction: main.recipe.instruction,
          isPublic: main.recipe.isPublic,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [], added: [] },
        ingredients: {
          edited: [
            {
              id: editedIngredient.id,
              quantity: 4,
              unit: "msk",
              order: editedIngredient.order,
              groupId: editedIngredient.groupId,
              ingredientId: fixtures.ingredients.salt.id,
            },
          ],
          removed: [],
          added: [],
        },
        contained: { edited: [], removed: [], added: [] },
      }),
      `/recipes/${main.recipe.id}`,
    );

    const baseItem = await getItemByRecipeIngredientId(baseMenu.id, editedIngredient.id);
    const scaledItem = await getItemByRecipeIngredientId(scaledMenu.id, editedIngredient.id);

    expect(baseItem?.quantity).toBe(4);
    expect(baseItem?.unit).toBe("msk");
    expect(baseItem?.ingredientId).toBe(fixtures.ingredients.salt.id);
    expect(scaledItem?.quantity).toBe(12);
    expect(scaledItem?.unit).toBe("msk");
    expect(scaledItem?.ingredientId).toBe(fixtures.ingredients.salt.id);
  });

  test("scales newly added ingredients for existing menu rows", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Stew", quantity: 2, unit: "port" },
      groups: [
        {
          name: "Main",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 1,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
    });
    const parent = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Dinner", quantity: 1, unit: "port" },
      groups: [
        {
          name: "Parent",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.egg.id,
              quantity: 1,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: main.recipe.id, quantity: 4 }],
    });

    await addToMenu({
      id: main.recipe.id,
      quantity: 4,
    });
    await addToMenu({
      id: parent.recipe.id,
    });

    const mainMenu = defined(
      await db.query.menu.findFirst({
        where: and(eq(menu.recipeId, main.recipe.id), eq(menu.quantity, 4)),
      }),
    );
    const parentMenu = defined(
      await db.query.menu.findFirst({
        where: eq(menu.recipeId, parent.recipe.id),
      }),
    );
    const addedIngredientId = randomUUID();

    await expectRedirect(
      updateRecipe({
        recipe: {
          id: main.recipe.id,
          name: main.recipe.name,
          quantity: main.recipe.quantity,
          unit: main.recipe.unit,
          instruction: main.recipe.instruction,
          isPublic: main.recipe.isPublic,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [], added: [] },
        ingredients: {
          edited: [],
          removed: [],
          added: [
            {
              id: addedIngredientId,
              quantity: 3,
              unit: "st",
              order: 1,
              groupId: main.groups[0]!.id,
              ingredientId: fixtures.ingredients.tomato.id,
            },
          ],
        },
        contained: { edited: [], removed: [], added: [] },
      }),
      `/recipes/${main.recipe.id}`,
    );

    expect((await getItemByRecipeIngredientId(mainMenu.id, addedIngredientId))?.quantity).toBe(6);
    expect((await getItemByRecipeIngredientId(parentMenu.id, addedIngredientId))?.quantity).toBe(6);
  });
});

describe("removeRecipe", () => {
  test("deletes only the current user's recipe, removes the search document, and redirects", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);
    const owned = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Owned Recipe" },
      groups: [
        {
          name: "Group",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.flour.id,
              quantity: 1,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
    });
    const other = await insertRecipeGraph({
      userId: fixtures.otherUser.id,
      recipe: { name: "Other Recipe" },
      groups: [
        {
          name: "Group",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.salt.id,
              quantity: 1,
              unit: "tsk",
              order: 0,
            },
          ],
        },
      ],
    });

    await expectRedirect(
      removeRecipe({
        id: owned.recipe.id,
      }),
      "/recipes",
    );

    const remainingOwned = await db.query.recipe.findFirst({
      where: eq(recipe.id, owned.recipe.id),
    });
    const remainingOther = await db.query.recipe.findFirst({
      where: eq(recipe.id, other.recipe.id),
    });

    expect(remainingOwned).toBeUndefined();
    expect(remainingOther).toBeTruthy();
    expect(sideEffectState.searchRemovals).toEqual([owned.recipe.id]);
  });
});

describe("copyRecipe", () => {
  test("copies a recipe tree with fresh ids for the target user", async () => {
    const fixtures = await seedBaseFixtures();
    authorizeAs(fixtures.user);
    const child = await insertRecipeGraph({
      userId: fixtures.otherUser.id,
      recipe: { name: "Child Copy", quantity: 2, unit: "port" },
      groups: [
        {
          name: "Child Group",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.cheese.id,
              quantity: 1,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
    });
    const parent = await insertRecipeGraph({
      userId: fixtures.otherUser.id,
      recipe: {
        name: "Parent Copy",
        quantity: 4,
        unit: "port",
        isPublic: true,
      },
      groups: [
        {
          name: "Parent Group",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.tomato.id,
              quantity: 2,
              unit: "st",
              order: 0,
            },
          ],
        },
      ],
      contained: [{ recipeId: child.recipe.id, quantity: 3 }],
    });

    const copyError = await captureError(
      copyRecipe({
        id: parent.recipe.id,
      }),
    );

    const copiedRecipes = await db.query.recipe.findMany({
      where: eq(recipe.userId, fixtures.user.id),
      with: {
        groups: { with: { ingredients: true } },
        contained: true,
      },
    });

    expect(copiedRecipes).toHaveLength(2);
    expect(copiedRecipes.map((row) => row.name).sort()).toEqual(["Child Copy", "Parent Copy"]);
    expect(
      copiedRecipes.every((row) => row.id !== parent.recipe.id && row.id !== child.recipe.id),
    ).toBe(true);

    const copiedParent = defined(copiedRecipes.find((row) => row.name === "Parent Copy"));
    const copiedChild = defined(copiedRecipes.find((row) => row.name === "Child Copy"));
    expect(copyError).toBeInstanceOf(RedirectSignal);
    expect(copiedParent.contained).toHaveLength(1);
    expect(copiedParent.contained[0]?.recipeId).toBe(copiedChild.id);
    expect(copiedParent.contained[0]?.quantity).toBe(3);
    expect(sideEffectState.searchAdds).toHaveLength(2);
    expect(sideEffectState.redirects).toHaveLength(1);
    expect(sideEffectState.redirects[0]).toBe(`/recipes/${copiedParent.id}`);
  });

  test("ungroups ingredients when a group is deleted without losing items and preserves ungroupedOrder on copy", async () => {
    const fixtures = await seedBaseFixtures();
    const main = await insertRecipeGraph({
      userId: fixtures.user.id,
      recipe: { name: "Flexible Soup", ungroupedOrder: 1, isPublic: true },
      groups: [
        {
          name: "Sauce",
          order: 0,
          ingredients: [
            {
              ingredientId: fixtures.ingredients.milk.id,
              quantity: 2,
              unit: "dl",
              order: 0,
            },
          ],
        },
      ],
      ungroupedIngredients: [
        {
          ingredientId: fixtures.ingredients.salt.id,
          quantity: 1,
          unit: "tsk",
          order: 0,
        },
      ],
    });
    const sauceGroup = main.groups[0]!;
    const milkIngredient = main.ingredients.find(
      (i) => i.ingredientId === fixtures.ingredients.milk.id,
    )!;
    const menuRow = await insertMenuWithItems({
      userId: fixtures.user.id,
      recipeId: main.recipe.id,
      quantity: 1,
      itemRows: [
        {
          ingredientId: milkIngredient.ingredientId,
          recipeIngredientId: milkIngredient.id,
          quantity: milkIngredient.quantity,
          unit: milkIngredient.unit,
        },
      ],
    });

    authorizeAs(fixtures.user);
    await expectRedirect(
      updateRecipe({
        recipe: {
          id: main.recipe.id,
          name: main.recipe.name,
          quantity: main.recipe.quantity,
          unit: main.recipe.unit,
          instruction: main.recipe.instruction,
          isPublic: true,
          ungroupedOrder: 0,
        },
        groups: { edited: [], removed: [sauceGroup.id], added: [] },
        ingredients: {
          edited: [
            {
              id: milkIngredient.id,
              groupId: null,
              ingredientId: milkIngredient.ingredientId,
              quantity: milkIngredient.quantity,
              unit: milkIngredient.unit,
              order: 1,
            },
          ],
          removed: [],
          added: [],
        },
        contained: { edited: [], removed: [], added: [] },
      }),
      `/recipes/${main.recipe.id}`,
    );

    const fetched = await getRecipeById({ id: main.recipe.id });
    expect(fetched.ungroupedOrder).toBe(0);
    expect(fetched.groups).toHaveLength(0);
    expect(fetched.ingredients).toHaveLength(2);
    expect(fetched.ingredients.every((i) => i.groupId === null)).toBe(true);
    expect(await getRecipeItems(menuRow.id)).toHaveLength(1);

    resetSideEffects();
    authorizeAs(fixtures.otherUser);
    const copyError = await captureError(copyRecipe({ id: main.recipe.id }));
    expect(copyError).toBeInstanceOf(RedirectSignal);
    const copied = await db.query.recipe.findFirst({
      where: eq(recipe.userId, fixtures.otherUser.id),
      with: { ingredients: true, groups: true },
    });
    expect(copied?.ungroupedOrder).toBe(0);
    expect(copied?.groups).toHaveLength(0);
    expect(copied?.ingredients).toHaveLength(2);
    expect(copied?.ingredients.every((i) => i.groupId === null)).toBe(true);
  });
});
