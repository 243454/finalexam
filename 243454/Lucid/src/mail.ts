import { Entity, PrimaryColumn, Column } from "typeorm";
import {
  IsIn,
  IsString,
  Min,
  IsInt,
  Length,
  Matches,
  IsArray,
  ArrayMaxSize,
} from "class-validator";
export class Note {
  @Matches(/^[a-zA-Z0-9_-]{1,64}$/) tag!: string;
  @IsInt() @Min(0) version!: number;
  @IsString() @Length(1, 90) text!: string;
  @IsIn(["add", "remove"]) op!: string;
  @IsArray() @ArrayMaxSize(256) @IsString({ each: true }) seen!: string[];
}
@Entity()
export class MarginNote {
  @PrimaryColumn() uid!: string;
  @Column() dive!: string;
  @Column() actor!: string;
  @Column("simple-json") payload!: Note;
}
@Entity()
export class Dispatch {
  @PrimaryColumn() uid!: string;
  @Column() dive!: string;
  @Column() version!: number;
  @Column({ default: false }) sent!: boolean;
}
@Entity()
export class Bulletin {
  @PrimaryColumn() uid!: string;
  @Column() dive!: string;
  @Column() version!: number;
  @Column("simple-json") summary!: object;
}
// Observed-remove set: union of adds and removed tags, order independent.
export function visible(notes: Note[]) {
  const removed = new Set(
    notes.filter((n) => n.op === "remove").flatMap((n) => n.seen),
  );
  const adds = new Map<string, Note>();
  for (const n of notes)
    if (n.op === "add" && !removed.has(n.tag)) adds.set(n.tag, n);
  return [...adds.values()].sort((a, b) => (a.tag < b.tag ? -1 : 1));
}
