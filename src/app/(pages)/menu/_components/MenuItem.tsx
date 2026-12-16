"use client";
import Link from "next/link";
import DatePicker from "~/components/common/DatePicker";
import { updateMenuDate } from "~/server/api/menu";
import { type MenuItem } from "~/server/shared";
import EditQuantity from "./EditQuantity";
import RemoveFromMenuButton from "../RemoveFromMenuButton";

type Props = {
  item: MenuItem;
};

const MenuItemComponent = ({ item }: Props) => {
  const { id, recipe, day } = item;
  const { name } = recipe;

  const handleUpdateMenuDate = async (day: string | null) => updateMenuDate({ id, day, name });

  return (
    <li className="flex flex-col gap-1 rounded-md bg-c2 px-2 font-bold text-c5">
      <Link className="truncate pt-1 text-sm" href={`/menu/${id}`}>
        {name}
      </Link>
      <div className="flex w-full items-center justify-between gap-1 py-1 select-none">
        <div className="flex items-center gap-4">
          <DatePicker date={day ? new Date(day) : undefined} setDate={handleUpdateMenuDate} />
          <EditQuantity item={item} />
        </div>
        <RemoveFromMenuButton id={id} name={name} />
      </div>
    </li>
  );
};

export default MenuItemComponent;
