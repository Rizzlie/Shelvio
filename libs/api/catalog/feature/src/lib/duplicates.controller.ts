import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { type Actor, CurrentActor, SessionGuard } from '@shelvio/api/auth';
import { Catalog } from '@shelvio/api/catalog/domain';
import { type Duplicate, DuplicatesQuery } from '@shelvio/shared/contracts';
import { createZodDto } from 'nestjs-zod';

class DuplicatesQueryDto extends createZodDto(DuplicatesQuery) {}

/** The items the actor already has or wants that are the same edition. */
@Controller('duplicates')
@UseGuards(SessionGuard)
export class DuplicatesController {
  constructor(private readonly catalog: Catalog) {}

  /** Owned items first; an empty list when there is none. */
  @Get()
  find(
    @CurrentActor() actor: Actor,
    @Query() { excludeItemId, ...ids }: DuplicatesQueryDto,
  ): Promise<Duplicate[]> {
    return this.catalog.findDuplicates(actor, ids, excludeItemId);
  }
}
