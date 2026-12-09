import { DragDropProvider } from "@dnd-kit/react";
import { move } from "@dnd-kit/helpers";
import { CollisionPriority } from "@dnd-kit/abstract";
import { useSortable } from "@dnd-kit/react/sortable";
import type { Recipe } from "~/server/shared";
import Icon from "~/components/common/Icon";
import { cn, UNGROUPED_GROUP_ID } from "~/lib/utils";
import SearchModal from "~/components/common/SearchModal";
import { searchItem } from "~/server/api/items";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "~/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { RestrictToVerticalAxis } from "@dnd-kit/abstract/modifiers";
import { type NameType, nameSchema } from "~/zod/zodSchemas";

type Props = {
  groups: Record<string, Recipe["ingredients"]>;
  setGroups: (groups: Record<string, Recipe["ingredients"]>) => void;
  groupsOrder: { id: string; name: string }[];
  setGroupsOrder: (order: { id: string; name: string }[]) => void;
};
const SortableIngredients = ({ groups, setGroups, groupsOrder, setGroupsOrder }: Props) => {
  const form = useForm<NameType>({
    resolver: zodResolver(nameSchema),
    defaultValues: { name: "" },
    mode: "onSubmit",
    criteriaMode: "all",
    shouldFocusError: true,
  });

  const handleAddGroup = ({ name }: NameType) => {
    const normalizedName = name.trim().toLowerCase();
    if (
      groupsOrder
        .filter((g) => g.id !== UNGROUPED_GROUP_ID)
        .map((g) => g.name.toLowerCase())
        .includes(normalizedName)
    ) {
      form.setError("name", { message: "Delmoment finns redan" });
      return;
    }
    const id = crypto.randomUUID();
    setGroups({ ...groups, [id]: [] });
    setGroupsOrder([...groupsOrder, { name: normalizedName, id }]);
    toast.success("Lade till delmoment " + name);
    form.reset();
  };

  const handleRemoveGroup = (groupId: string) => {
    const group = groups[groupId];
    if (!group || groupId === UNGROUPED_GROUP_ID) {
      return;
    }
    const ungroupedItems = groups[UNGROUPED_GROUP_ID] ?? [];
    const mergedUngrouped = [...ungroupedItems, ...group].map((item, order) => ({
      ...item,
      groupId: null,
      order,
    }));
    const { [groupId]: _, ...remainingGroups } = groups;
    setGroups({
      ...remainingGroups,
      [UNGROUPED_GROUP_ID]: mergedUngrouped,
    });
    setGroupsOrder(groupsOrder.filter((g) => g.id !== groupId));
  };

  const handleAddIngredient = ({
    groupId,
    ingredient,
  }: {
    groupId: string;
    ingredient: Omit<Recipe["ingredients"][number], "order" | "recipeId">;
  }) => {
    const groupItems = groups[groupId];
    if (!groupItems) {
      throw new Error("Group not found");
    }
    setGroups({
      ...groups,
      [groupId]: [...groupItems, { ...ingredient, recipeId: "" }].map((i, order) => ({
        ...i,
        order,
      })),
    });
  };

  const handleUpdateIngredient = ({
    groupId,
    id,
    ingredient,
  }: {
    groupId: string;
    id: string;
    ingredient: Omit<Recipe["ingredients"][number], "recipeId">;
  }) => {
    const group = groups[groupId];
    if (!group) {
      throw new Error("Group not found");
    }
    setGroups({
      ...groups,
      [groupId]: group.map((i, order) => (i.id === id ? { ...i, ...ingredient, order } : i)),
    });
  };

  const handleRemoveIngredientFromGroup = ({ groupId, id }: { groupId: string; id: string }) => {
    const group = groups[groupId];
    if (!group) {
      throw new Error("Group not found");
    }
    setGroups({
      ...groups,
      [groupId]: group.filter((i) => i.id !== id),
    });
  };

  return (
    <>
      <DragDropProvider
        onDragOver={(event) => {
          const { source } = event.operation;
          if (source?.type === "column") {
            return;
          }
          setGroups(move(groups, event));
        }}
        onDragEnd={(event) => {
          const { source } = event.operation;
          if (event.canceled) {
            return;
          }
          if (source?.type === "column") {
            setGroupsOrder(move(groupsOrder, event));
          }
        }}
      >
        <ul className="flex flex-col gap-2">
          {groupsOrder.map(({ id, name }, groupIndex) => (
            <Group
              key={id}
              group={{ name, id }}
              index={groupIndex}
              handleRemoveGroup={handleRemoveGroup}
              handleAddIngredient={handleAddIngredient}
            >
              {groups[id]?.map((item, index) => (
                <Ingredient
                  key={item.id}
                  item={item}
                  index={index}
                  group={{ name: groupsOrder[groupIndex]!.name, id }}
                  handleUpdateIngredient={handleUpdateIngredient}
                  handleRemoveIngredientFromGroup={handleRemoveIngredientFromGroup}
                />
              ))}
            </Group>
          ))}
        </ul>
      </DragDropProvider>
      <Form {...form}>
        <div className="flex items-end gap-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="w-full">
                <FormLabel>Delmoment</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void form.handleSubmit(handleAddGroup)();
                      }
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="button" onClick={form.handleSubmit(handleAddGroup)}>
            Lägg till
          </Button>
        </div>
      </Form>
    </>
  );
};

type GroupProps = {
  group: { name: string; id: string };
  index: number;
  children: React.ReactNode;
  handleAddIngredient: ({
    groupId,
    ingredient,
  }: {
    groupId: string;
    ingredient: Omit<Recipe["ingredients"][number], "order" | "recipeId">;
  }) => void;
  handleRemoveGroup: (groupId: string) => void;
};

const Group = ({ children, group, index, handleAddIngredient, handleRemoveGroup }: GroupProps) => {
  const { ref, handleRef, isDragging } = useSortable({
    id: group.id,
    index,
    type: "column",
    collisionPriority: CollisionPriority.Low,
    accept: ["item", "column"],
    modifiers: [RestrictToVerticalAxis],
  });

  return (
    <li ref={ref} className={cn("flex flex-col gap-2", isDragging && "opacity-50")}>
      <div className="flex items-center gap-2">
        <button type="button" ref={handleRef}>
          <Icon className="cursor-grab" icon="GripHorizontal" />
        </button>
        <span className="first-letter:capitalize">{group.name}</span>
        {group.id !== UNGROUPED_GROUP_ID && (
          <Icon icon="Trash" onClick={() => handleRemoveGroup(group.id)} />
        )}
        <SearchModal
          title="vara"
          onSearch={searchItem}
          addIcon
          onSubmit={async (i) =>
            handleAddIngredient({
              groupId: group.id,
              ingredient: {
                quantity: i.quantity,
                unit: i.unit,
                id: crypto.randomUUID(),
                ingredient: { name: i.name },
                ingredientId: i.id,
                groupId: group.id === UNGROUPED_GROUP_ID ? null : group.id,
              },
            })
          }
        />
      </div>
      <ul className="min-h-10 space-y-1 border p-1">{children}</ul>
    </li>
  );
};

type IngredientProps = {
  item: Recipe["ingredients"][number];
  index: number;
  group: { name: string; id: string };
  handleUpdateIngredient: ({
    groupId,
    id,
    ingredient,
  }: {
    groupId: string;
    id: string;
    ingredient: Omit<Recipe["ingredients"][number], "recipeId">;
  }) => void;
  handleRemoveIngredientFromGroup: ({ groupId, id }: { groupId: string; id: string }) => void;
};

const Ingredient = ({
  item,
  group,
  index,
  handleUpdateIngredient,
  handleRemoveIngredientFromGroup,
}: IngredientProps) => {
  const { ref, handleRef, isDragging } = useSortable({
    id: item.id,
    index,
    group: group.id,
    type: "item",
    accept: "item",
  });

  return (
    <li
      className={cn(
        "flex w-full items-center justify-between gap-2 rounded-md bg-c2 p-1",
        isDragging && "opacity-50",
      )}
      ref={ref}
    >
      <button type="button" ref={handleRef}>
        <Icon className="cursor-grab" icon="GripHorizontal" />
      </button>
      <div className="flex w-full items-center justify-between">
        <span className="first-letter:capitalize">{item.ingredient.name}</span>
        <div className="flex items-center gap-1">
          <span>{item.quantity}</span>
          <span>{item.unit}</span>
          <SearchModal
            title="vara"
            onSearch={searchItem}
            item={{
              ...item,
              name: item.ingredient.name,
              id: item.ingredientId,
            }}
            onSubmit={async (i) =>
              handleUpdateIngredient({
                groupId: group.id,
                id: item.id,
                ingredient: {
                  quantity: i.quantity,
                  unit: i.unit,
                  ingredient: { name: i.name },
                  id: item.id,
                  order: item.order,
                  groupId: group.id === UNGROUPED_GROUP_ID ? null : group.id,
                  ingredientId: i.id,
                },
              })
            }
          />
          <button
            type="button"
            onClick={() =>
              handleRemoveIngredientFromGroup({
                groupId: group.id,
                id: item.id,
              })
            }
          >
            <Icon icon="Trash" />
          </button>
        </div>
      </div>
    </li>
  );
};

export default SortableIngredients;
