import {
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  InternalServerErrorException,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { IGameService } from 'src/application/service/IGameService';
import { PlayerNameDTO } from '../dto/PlayerNameDTO';
import {
  GameError,
  GameNotFound,
  PlayerValidationError,
  RepositoryError,
} from 'src/shared/domainError';
import { RoomPlayerDTO } from '../dto/RoomPlayerDTO';
import { GameStateDTO } from '../dto/GameStateDTO';
import { GameHistoryDTO } from '../dto/GameHistoryDTO';
import { PaginatedGamesDTO } from '../dto/PaginatedGamesDTO';
import { ListGamesQueryDTO } from '../dto/ListGamesQueryDTO';
import { LeaveGameDTO } from '../dto/LeaveGameDTO';
import { LeaveGameResponseDTO } from '../dto/LeaveGameResponseDTO';

@ApiTags('games')
@Controller('games')
export class GameController {
  constructor(@Inject(IGameService) private readonly gameService: IGameService) {}

  @Post()
  @ApiOperation({
    summary: 'Creates a new chess game, need a second player to join.',
    description:
      'Given a player nickname, creates a new room with default values and state as waiting. Needs a second player to start the game.',
  })
  @ApiBody({ type: PlayerNameDTO })
  @ApiCreatedResponse({
    description: 'Room created successfully.',
    type: RoomPlayerDTO,
  })
  @ApiResponse({
    status: 422,
    description: 'Player validation error(lenth, invalid chars)',
  })
  @ApiResponse({
    status: 500,
    description: 'An unexpected error occured',
  })
  async createGameRoom(
    @Res({ passthrough: true }) response: Response,
    @Body() body: PlayerNameDTO,
  ): Promise<RoomPlayerDTO> {
    const game = await this.gameService.createGame(body.playerName);
    if (game.isLeft()) {
      if (game.value instanceof PlayerValidationError) {
        throw new UnprocessableEntityException(game.value.errorMessage ?? 'Invalid player name,');
      }
      if (game.value instanceof RepositoryError) {
        throw new InternalServerErrorException('Game room cannot be created, try again!');
      }
      throw new InternalServerErrorException('Game room cannot be created, try again!');
    }

    response.status(201);
    return {
      roomId: game.value.gameId,
      playerId: game.value.playersId.white,
    };
  }

  @Post(':roomId/join')
  @ApiOperation({
    summary: 'Joins a new game',
    description: 'Given a player nickname, join in a room, game immediately starts.',
  })
  @ApiBody({ type: PlayerNameDTO })
  @ApiCreatedResponse({
    description: 'Joined successfully. Game is now active.',
    type: RoomPlayerDTO,
  })
  @ApiResponse({
    status: 404,
    description: 'Room not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Game is not in waiting state (already full or finished)',
  })
  @ApiResponse({
    status: 422,
    description: 'Player validation error (length, invalid chars)',
  })
  @ApiResponse({
    status: 500,
    description: 'An unexpected error occured',
  })
  async joinGameRoom(
    @Param('roomId') roomId: string,
    @Res({ passthrough: true }) response: Response,
    @Body() roomPlayerDTO: PlayerNameDTO,
  ): Promise<RoomPlayerDTO> {
    const game = await this.gameService.joinGame(roomId, roomPlayerDTO.playerName);
    if (game.isLeft()) {
      if (game.value instanceof RepositoryError) {
        throw new InternalServerErrorException('Game room cannot be joined, try again!');
      }
      if (game.value instanceof PlayerValidationError) {
        throw new UnprocessableEntityException(game.value.errorMessage ?? 'Invalid player name,');
      }
      if (game.value instanceof GameError) {
        throw new ConflictException('Game room is full, try another room!');
      }
      if (game.value instanceof GameNotFound) {
        throw new NotFoundException(game.value.errorMessage ?? 'Game room not found.');
      }
      throw new InternalServerErrorException('Game room cannot be joined, try again!');
    }

    response.status(201);
    return {
      roomId: game.value.gameId,
      playerId: game.value.playersId.black!,
    };
  }

  @Post(':roomId/leave')
  @ApiOperation({
    summary: 'Leave a game',
    description: 'Allows the white player to leave a game that is waiting for an opponent.',
  })
  @ApiBody({ type: LeaveGameDTO })
  @ApiOkResponse({
    description: 'Left the game successfully.',
    type: LeaveGameResponseDTO,
  })
  @ApiResponse({
    status: 404,
    description: 'Room not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Game cannot be left (not waiting for opponent, or player is not white)',
  })
  @ApiResponse({
    status: 500,
    description: 'An unexpected error occurred',
  })
  async leaveGameRoom(
    @Param('roomId') roomId: string,
    @Res({ passthrough: true }) response: Response,
    @Body() body: LeaveGameDTO,
  ): Promise<LeaveGameResponseDTO> {
    const result = await this.gameService.leaveGame(roomId, body.playerId);
    if (result.isLeft()) {
      if (result.value instanceof RepositoryError) {
        throw new InternalServerErrorException('Unable to leave the game, try again!');
      }
      if (result.value instanceof GameError) {
        throw new ConflictException(result.value.errorMessage ?? 'Cannot leave the game.');
      }
      if (result.value instanceof GameNotFound) {
        throw new NotFoundException(result.value.errorMessage ?? 'Game room not found.');
      }
      throw new InternalServerErrorException('Unable to leave the game, try again!');
    }

    response.status(200);
    return { message: 'Successfully left the game' };
  }

  @Get(':roomId')
  @ApiOperation({
    summary: 'Get current game state',
    description:
      'Returns full state for the given room: board position, turn, status, players, etc.',
  })
  @ApiOkResponse({
    description: 'Current game state.',
    type: GameStateDTO,
  })
  @ApiResponse({
    status: 404,
    description: 'Room not found',
  })
  @ApiResponse({
    status: 500,
    description: 'An unexpected error occurred',
  })
  async getGameRoomState(
    @Param('roomId') roomId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GameStateDTO> {
    const game = await this.gameService.getGameState(roomId);
    if (game.isLeft()) {
      if (game.value instanceof RepositoryError) {
        throw new InternalServerErrorException('Unable to retrieve game state, try again!');
      }
      if (game.value instanceof GameNotFound) {
        throw new NotFoundException(game.value.errorMessage ?? 'Game room not found.');
      }
      throw new InternalServerErrorException('Unable to retrieve game state, try again!');
    }

    response.status(200);
    return game.value;
  }

  @Get(':roomId/history')
  @ApiOperation({
    summary: 'Get move history of a game',
    description: 'Returns the ordered list of moves plus the full PGN string.',
  })
  @ApiOkResponse({
    description: 'Move history and PGN.',
    type: GameHistoryDTO,
  })
  @ApiResponse({
    status: 404,
    description: 'Room not found',
  })
  @ApiResponse({
    status: 500,
    description: 'An unexpected error occurred',
  })
  async getGameRoomHistory(
    @Param('roomId') roomId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GameHistoryDTO> {
    const history = await this.gameService.getGameHistory(roomId);
    if (history.isLeft()) {
      if (history.value instanceof RepositoryError) {
        throw new InternalServerErrorException('Unable to retrieve game history, try again!');
      }
      if (history.value instanceof GameNotFound) {
        throw new NotFoundException(history.value.errorMessage ?? 'Game room not found.');
      }
      throw new InternalServerErrorException('Unable to retrieve game history, try again!');
    }

    response.status(200);
    return history.value;
  }

  @Get()
  @ApiOperation({
    summary: 'List games',
    description: 'Paginated list of games, optionally filtered by status.',
  })
  @ApiQuery({
    name: 'status',
    description: 'Filter by game status (waiting | active | finished)',
    required: false,
    example: 'active',
  })
  @ApiQuery({
    name: 'limit',
    description: 'Maximum number of games to return (1-100)',
    required: false,
    example: 20,
  })
  @ApiQuery({
    name: 'offset',
    description: 'Number of games to skip for pagination',
    required: false,
    example: 0,
  })
  @ApiOkResponse({
    description: 'Paginated list of games.',
    type: PaginatedGamesDTO,
  })
  @ApiResponse({
    status: 500,
    description: 'An unexpected error occurred',
  })
  async getGameRoomList(
    @Res({ passthrough: true }) response: Response,
    @Query() query: ListGamesQueryDTO,
  ): Promise<PaginatedGamesDTO> {
    const status = query.status as string | undefined;
    const limit = query.limit != null ? Number(query.limit) : 20;
    const offset = query.offset != null ? Number(query.offset) : 0;

    const result = await this.gameService.listGames(status, limit, offset);
    if (result.isLeft()) {
      if (result.value instanceof RepositoryError) {
        throw new InternalServerErrorException('Unable to retrieve game list, try again!');
      }
      throw new InternalServerErrorException('Unable to retrieve game list, try again!');
    }

    response.status(200);
    return result.value;
  }
}
