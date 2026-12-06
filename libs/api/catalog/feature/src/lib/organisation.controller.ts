import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { type Actor, CurrentActor, SessionGuard } from '@shelvio/api/auth';
import { Catalog } from '@shelvio/api/catalog/domain';
import {
  CollectionParams,
  type OrganisationList,
  OrganisationParams,
  SaveOrganisationEntry,
  type Shelf,
  type Tag,
} from '@shelvio/shared/contracts';
import { createZodDto } from 'nestjs-zod';

class CollectionParamsDto extends createZodDto(CollectionParams) {}
class OrganisationParamsDto extends createZodDto(OrganisationParams) {}
class SaveOrganisationEntryDto extends createZodDto(SaveOrganisationEntry) {}

/*
 * Shelves and tags, for "Półki i tagi" and the item form. Thin: each route is one operation,
 * which checks access itself, so someone else's or a deleted collection, shelf or tag is 404
 * `common.notFound` like an unknown one.
 */

/** A collection's shelves: listed with their item counts, and added. */
@Controller('collections/:id/shelves')
@UseGuards(SessionGuard)
export class CollectionShelvesController {
  constructor(private readonly catalog: Catalog) {}

  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
  ): Promise<OrganisationList> {
    return this.catalog.listShelves(actor, id);
  }

  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
    @Body() body: SaveOrganisationEntryDto,
  ): Promise<Shelf> {
    return this.catalog.createShelf(actor, id, body);
  }
}

/** One shelf: renamed, or deleted (its items stay, without a shelf). */
@Controller('shelves')
@UseGuards(SessionGuard)
export class ShelvesController {
  constructor(private readonly catalog: Catalog) {}

  @Patch(':id')
  rename(
    @CurrentActor() actor: Actor,
    @Param() { id }: OrganisationParamsDto,
    @Body() body: SaveOrganisationEntryDto,
  ): Promise<Shelf> {
    return this.catalog.renameShelf(actor, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@CurrentActor() actor: Actor, @Param() { id }: OrganisationParamsDto): Promise<void> {
    return this.catalog.deleteShelf(actor, id);
  }
}

/** A collection's tags: listed with their item counts, and added. */
@Controller('collections/:id/tags')
@UseGuards(SessionGuard)
export class CollectionTagsController {
  constructor(private readonly catalog: Catalog) {}

  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
  ): Promise<OrganisationList> {
    return this.catalog.listTags(actor, id);
  }

  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
    @Body() body: SaveOrganisationEntryDto,
  ): Promise<Tag> {
    return this.catalog.createTag(actor, id, body);
  }
}

/** One tag: renamed, or deleted (taken off its items). */
@Controller('tags')
@UseGuards(SessionGuard)
export class TagsController {
  constructor(private readonly catalog: Catalog) {}

  @Patch(':id')
  rename(
    @CurrentActor() actor: Actor,
    @Param() { id }: OrganisationParamsDto,
    @Body() body: SaveOrganisationEntryDto,
  ): Promise<Tag> {
    return this.catalog.renameTag(actor, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@CurrentActor() actor: Actor, @Param() { id }: OrganisationParamsDto): Promise<void> {
    return this.catalog.deleteTag(actor, id);
  }
}
