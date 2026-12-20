"use client";

import { type Dispatch, type SetStateAction, useState } from "react";
import { Button } from "~/components/ui/button";
import { Calendar } from "~/components/ui/calendar";
import { Spinner } from "~/components/ui/spinner";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { updateMenuDate } from "~/server/api/menu";
import { type MenuItem } from "~/server/shared";
import { dateToString } from "~/lib/utils";

type Props = {
  item: MenuItem;
  onOpenChange: Dispatch<SetStateAction<boolean>>;
  open: boolean;
};
const EditDateDialog = ({
  item: {
    id,
    recipe: { name },
    day,
  },
  onOpenChange,
  open,
}: Props) => {
  const [date, setDate] = useState(day ? new Date(day) : undefined);
  const [loading, setLoading] = useState(false);

  const handleUpdateMenuDate = async (day: string | null) => {
    setLoading(true);
    try {
      await updateMenuDate({ id, day, name });
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ändra datum</DialogTitle>
        </DialogHeader>
        <Calendar mode="single" weekStartsOn={1} selected={date} onSelect={setDate} autoFocus />
        <DialogFooter className="flex flex-row justify-between md:justify-end">
          <DialogClose
            render={
              <Button type="button" variant="secondary">
                Avbryt
              </Button>
            }
          />
          {day && (
            <Button disabled={loading} onClick={async () => handleUpdateMenuDate(null)}>
              Ta bort datum
            </Button>
          )}
          <Button
            disabled={loading}
            onClick={async () => handleUpdateMenuDate(date ? dateToString(date) : null)}
          >
            {loading && <Spinner className="mr-2" />}
            Spara
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EditDateDialog;
