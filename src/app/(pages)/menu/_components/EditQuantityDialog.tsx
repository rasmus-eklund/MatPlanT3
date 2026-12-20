"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type Dispatch, type SetStateAction } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { updateMenuQuantity } from "~/server/api/menu";

import { Spinner } from "~/components/ui/spinner";

const formSchema = z.object({
  quantity: z.coerce.number<number>().positive(),
});

const EditQuantityDialog = ({
  id,
  quantity,
  open,
  onOpenChange,
}: {
  id: string;
  quantity: number;
  open: boolean;
  onOpenChange: Dispatch<SetStateAction<boolean>>;
}) => {
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { quantity },
  });

  const onSubmit = async ({ quantity }: z.infer<typeof formSchema>) => {
    await updateMenuQuantity({ id, quantity });
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ändra kvantitet</DialogTitle>
          <DialogDescription>Detta kommer att skala om varorna i inköpslistan.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            id="updateMenuQuantity"
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-8"
          >
            <FormField
              control={form.control}
              name="quantity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kvantitet</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
        </Form>
        <DialogFooter className="flex flex-row justify-between md:justify-end">
          <DialogClose
            render={
              <Button type="button" variant="secondary">
                Avbryt
              </Button>
            }
          />
          <Button form="updateMenuQuantity" type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Spinner className="mr-2" />}
            Spara
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EditQuantityDialog;
