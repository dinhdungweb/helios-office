import {Allow,ArrayMaxSize,IsArray,IsBoolean,IsIn,IsInt,IsObject,IsOptional,IsString,IsUUID,Matches,Max,MaxLength,Min,ValidateNested} from "class-validator";
import {Type} from "class-transformer";

export class EmployeeFieldWriteDto {
 @IsObject() definition!:Record<string,unknown>;
 @IsBoolean() active!:boolean;
 @IsOptional() @IsInt() @Min(1) version?:number;
}
export class EmployeeFieldVersionDto {
 @Type(()=>Number) @IsInt() @Min(1) version!:number;
}
export class EmployeeFieldReferenceQueryDto {
 @IsIn(["employee","user","department","contract","file"]) type!:"employee"|"user"|"department"|"contract"|"file";
 @IsOptional() @IsString() @MaxLength(200) q?:string;
 @IsOptional() @IsString() @MaxLength(100000) @Matches(/^[A-Za-z0-9_-]+(?:,[A-Za-z0-9_-]+)*$/) ids?:string;
}
export class EmployeeFieldValueDto {
 @IsUUID("4") fieldId!:string;
 @IsInt() @Min(1) fieldVersion!:number;
 @IsInt() @Min(0) @Max(2147483646) version!:number;
 @Allow() value!:unknown;
}
export class EmployeeCustomValuesDto {
 @IsArray() @ArrayMaxSize(200) @ValidateNested({each:true}) @Type(()=>EmployeeFieldValueDto) values!:EmployeeFieldValueDto[];
}
