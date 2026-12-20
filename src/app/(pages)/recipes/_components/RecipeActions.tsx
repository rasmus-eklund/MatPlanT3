"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import Icon from "~/components/common/Icon";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { DropdownMenuItem } from "~/components/ui/dropdown-menu";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { AsyncDropdownMenu, AsyncDropdownMenuItem } from "~/components/common/AsyncDropdownMenu";
import { addToMenu } from "~/server/api/menu";
import { removeRecipe } from "~/server/api/recipes";
import type { Recipe } from "~/server/shared";
import {
  AsyncCopyIngredientsMenuItem,
  AsyncCopyLinkToRecipeMenuItem,
} from "~/components/common/DropdownActions";
import { toast } from "sonner";

type Props = {
  recipe: Recipe;
  deleteDescription?: ReactNode;
  hideEdit?: boolean;
};

const RecipeDropdownMenu = ({ recipe, deleteDescription, hideEdit = false }: Props) => {
  const [asyncDeleteOpen, setAsyncDeleteOpen] = useState(false);
  const [removingRecipe, setRemovingRecipe] = useState(false);

  const handleRemoveRecipe = async () => {
    setRemovingRecipe(true);
    try {
      await removeRecipe({ id: recipe.id });
      toast.success(`Tog bort ${recipe.name}`);
    } finally {
      setRemovingRecipe(false);
    }
  };

  return (
    <>
      <AsyncDropdownMenu>
        <AsyncDropdownMenuItem
          action={() => addToMenu({ id: recipe.id })}
          successMessage={`Lade ${recipe.name} till menyn.`}
          render={
            <span className="flex gap-2">
              <Icon icon="MenuSquare" />
              <p className="text-nowrap">Lägg till meny</p>
            </span>
          }
        />

        {!hideEdit && (
          <DropdownMenuItem
            render={
              <Link href={`/recipes/${recipe.id}/edit`}>
                <Icon icon="Pencil" />
                <span>Redigera</span>
              </Link>
            }
          />
        )}

        {recipe.isPublic && <AsyncCopyLinkToRecipeMenuItem recipe={recipe} />}

        <DropdownMenuItem
          onClick={() => setAsyncDeleteOpen(true)}
          render={
            <span>
              <Icon icon="Trash" />
              <p>Ta bort</p>
            </span>
          }
        />
        <AsyncCopyIngredientsMenuItem recipe={recipe} />
      </AsyncDropdownMenu>
      <Dialog open={asyncDeleteOpen} onOpenChange={setAsyncDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ta bort recept</DialogTitle>
            <DialogDescription>
              {deleteDescription ?? "Detta kommer att ta bort receptet."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-row justify-between md:justify-end">
            <DialogClose
              render={
                <Button type="button" variant="secondary">
                  Avbryt
                </Button>
              }
            />
            <Button
              type="button"
              variant="destructive"
              disabled={removingRecipe}
              onClick={handleRemoveRecipe}
            >
              {removingRecipe && <Spinner className="mr-2" />}
              Ta bort
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default RecipeDropdownMenu;
