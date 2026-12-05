import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { SessionGuard } from '@shelvio/api/auth';
import { Catalog } from '@shelvio/api/catalog/domain';
import { type Genre, GenresQuery } from '@shelvio/shared/contracts';
import { createZodDto } from 'nestjs-zod';

class GenresQueryDto extends createZodDto(GenresQuery) {}

/** Each item type's fixed genre list, the same for everyone signed in. */
@Controller('genres')
@UseGuards(SessionGuard)
export class GenresController {
  constructor(private readonly catalog: Catalog) {}

  /** The genre picker's list: in order, without retired genres. */
  @Get()
  list(@Query() { itemType }: GenresQueryDto): Promise<Genre[]> {
    return this.catalog.listGenres(itemType);
  }
}
