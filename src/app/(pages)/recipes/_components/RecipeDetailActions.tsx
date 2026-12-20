"use client";

import { type ReactNode, useState } from "react";
import BackButton from "~/components/common/BackButton";
import Icon from "~/components/common/Icon";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { copyRecipe } from "~/server/api/recipes";
import type { Recipe } from "~/server/shared";
import RecipeDropdownMenu from "./RecipeActions";

type Props = {
  recipe: Recipe;
  deleteDescription?: ReactNode;
};

const RecipeDetailActions = ({ recipe, deleteDescription }: Props) => {
  const [loading, setLoading] = useState(false);

  const handleCopy = async () => {
    setLoading(true);
    await copyRecipe({ id: recipe.id });
    setLoading(false);
  };

  if (!recipe.yours) {
    return (
      <>
        <BackButton />
        <Button type="button" disabled={loading} onClick={handleCopy}>
          {loading && <Spinner className="mr-2" />}
          Kopiera recept
        </Button>
      </>
    );
  }

  return (
    <>
      <BackButton variant="ghost" size="icon" aria-label="Tillbaka">
        <Icon icon="ArrowLeft" />
      </BackButton>
      <RecipeDropdownMenu recipe={recipe} deleteDescription={deleteDescription} />
    </>
  );
};

export default RecipeDetailActions;
