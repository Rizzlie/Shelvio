import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { type Actor, CurrentActor, SessionGuard } from '@shelvio/api/auth';
import { Catalog } from '@shelvio/api/catalog/domain';
import {
  CollectionItemsQuery,
  type CollectionItemsPage,
  CollectionParams,
  CreateItem,
  type Item,
  ItemParams,
  MarkOwned,
  MoveItem,
  SetPhoto,
  UpdateItem,
} from '@shelvio/shared/contracts';
import { createZodDto } from 'nestjs-zod';
import type * as z from 'zod';

class CollectionParamsDto extends createZodDto(CollectionParams) {}
class CollectionItemsQueryDto extends createZodDto(CollectionItemsQuery) {}
/**
 * TypeScript can't extend a class whose instances are a union (book | vinyl), so this DTO is
 * declared over `object`. The pipe still validates with `CreateItem` and hands over its output.
 */
class CreateItemDto extends createZodDto(CreateItem as z.ZodType<object>) {}
/** As `CreateItemDto`, for the same union. */
class UpdateItemDto extends createZodDto(UpdateItem as z.ZodType<object>) {}
class ItemParamsDto extends createZodDto(ItemParams) {}
class MarkOwnedDto extends createZodDto(MarkOwned) {}
class MoveItemDto extends createZodDto(MoveItem) {}
class SetPhotoDto extends createZodDto(SetPhoto) {}

/**
 * Items inside one collection. Thin: each route is one operation, which checks access itself, so
 * someone else's or a deleted collection is 404 `common.notFound` like an unknown one.
 */
@Controller('collections/:id/items')
@UseGuards(SessionGuard)
export class CollectionItemsController {
  constructor(private readonly catalog: Catalog) {}

  /** The temporary collection list: newest first, 50 per page. */
  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
    @Query() query: CollectionItemsQueryDto,
  ): Promise<CollectionItemsPage> {
    return this.catalog.listCollectionItems(actor, id, query);
  }

  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
    @Body() body: CreateItemDto,
  ): Promise<Item> {
    return this.catalog.createItem(actor, id, body as CreateItem);
  }
}

/** One item, wherever it is. An item the actor can't see is 404 `common.notFound`. */
@Controller('items')
@UseGuards(SessionGuard)
export class ItemsController {
  constructor(private readonly catalog: Catalog) {}

  @Get(':id')
  get(@CurrentActor() actor: Actor, @Param() { id }: ItemParamsDto): Promise<Item> {
    return this.catalog.getItem(actor, id);
  }

  /** Replaces every editable field; the item type and collection stay. */
  @Put(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param() { id }: ItemParamsDto,
    @Body() body: UpdateItemDto,
  ): Promise<Item> {
    return this.catalog.updateItem(actor, id, body as UpdateItem);
  }

  /** "Mam to": a wanted item becomes owned; 409 `item.notWanted` for an owned one. */
  @Post(':id/mark-owned')
  @HttpCode(200)
  markOwned(
    @CurrentActor() actor: Actor,
    @Param() { id }: ItemParamsDto,
    @Body() body: MarkOwnedDto,
  ): Promise<Item> {
    return this.catalog.markOwned(actor, id, body);
  }

  /** "Przenieś": the item moves to another collection where the actor may edit items. */
  @Post(':id/move')
  @HttpCode(200)
  move(
    @CurrentActor() actor: Actor,
    @Param() { id }: ItemParamsDto,
    @Body() body: MoveItemDto,
  ): Promise<Item> {
    return this.catalog.moveItem(actor, id, body);
  }

  /** The item's photo becomes one the actor uploaded; 400 `image.notLinkable` otherwise. */
  @Put(':id/photo')
  setPhoto(
    @CurrentActor() actor: Actor,
    @Param() { id }: ItemParamsDto,
    @Body() body: SetPhotoDto,
  ): Promise<Item> {
    return this.catalog.setPhoto(actor, id, body);
  }

  /** The item no longer has a photo; answers with the item. */
  @Delete(':id/photo')
  removePhoto(@CurrentActor() actor: Actor, @Param() { id }: ItemParamsDto): Promise<Item> {
    return this.catalog.removePhoto(actor, id);
  }

  /** Soft delete: from then on the item is 404 like an unknown one. */
  @Delete(':id')
  @HttpCode(204)
  delete(@CurrentActor() actor: Actor, @Param() { id }: ItemParamsDto): Promise<void> {
    return this.catalog.deleteItem(actor, id);
  }
}
