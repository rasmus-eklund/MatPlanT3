"use client";
import Link from "next/link";
import BackButton from "~/components/common/BackButton";
import Icon from "~/components/common/Icon";
import { DropdownMenuItem } from "~/components/ui/dropdown-menu";
import { type Recipe } from "~/server/shared";
import {
  AsyncCopyIngredientsMenuItem,
  AsyncCopyLinkToRecipeMenuItem,
  AsyncRemoveFromMenu,
} from "~/components/common/DropdownActions";
import { AsyncDropdownMenu } from "~/components/common/AsyncDropdownMenu";
import { useState } from "react";
import EditQuantityDialog from "../_components/EditQuantityDialog";

type Props = {
  menuId: string;
  recipe: Recipe;
  parentRecipe?: boolean;
};

const MenuDetailActions = ({ menuId, recipe, parentRecipe }: Props) => {
  const [editQuantityOpen, setEditQuantityOpen] = useState(false);

  return (
    <>
      {parentRecipe && (
        <BackButton variant="ghost" size="icon" aria-label="Tillbaka">
          <Icon icon="ArrowLeft" />
        </BackButton>
      )}
      <AsyncDropdownMenu>
        <DropdownMenuItem
          render={
            <Link href={`/recipes/${recipe.id}/edit`} className="flex items-center gap-2">
              <Icon icon="Pencil" />
              <span>Redigera</span>
            </Link>
          }
        />
        {parentRecipe && (
          <>
            <AsyncRemoveFromMenu id={menuId} name={recipe.name} navigateToMenu />
            <DropdownMenuItem
              onClick={() => setEditQuantityOpen(true)}
              render={
                <span>
                  <Icon icon="Pencil" />
                  <span>Ändra kvantitet</span>
                </span>
              }
            />
          </>
        )}
        {recipe.isPublic && <AsyncCopyLinkToRecipeMenuItem recipe={recipe} />}
        <AsyncCopyIngredientsMenuItem recipe={recipe} />
      </AsyncDropdownMenu>
      {parentRecipe && (
        <EditQuantityDialog
          id={menuId}
          quantity={recipe.quantity}
          open={editQuantityOpen}
          onOpenChange={setEditQuantityOpen}
        />
      )}
    </>
  );
};

export default MenuDetailActions;
