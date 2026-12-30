-- A stand-in for the parts of an Esri SDE geodatabase the publisher touches:
-- the dictionary tables it reads and the two functions its INSERT calls. Names
-- and signatures follow the real ones; the geometry type only keeps what it was given.
-- Statements end with a line holding a single slash. Run as SYSTEM.
CREATE USER sde IDENTIFIED BY "sde_test" QUOTA UNLIMITED ON users
/
GRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE, CREATE TYPE, CREATE PROCEDURE, CREATE VIEW TO sde
/
CREATE USER gis_owner IDENTIFIED BY "owner_test" QUOTA UNLIMITED ON users
/
GRANT CREATE SESSION, CREATE TABLE TO gis_owner
/
CREATE TABLE sde.table_registry (
  registration_id NUMBER(38) PRIMARY KEY, table_name NVARCHAR2(160),
  owner NVARCHAR2(32), rowid_column NVARCHAR2(32))
/
CREATE TABLE sde.st_geometry_columns (
  owner NVARCHAR2(32), table_name NVARCHAR2(32), column_name NVARCHAR2(32),
  geometry_type NVARCHAR2(32), srid NUMBER(38))
/
CREATE TABLE sde.st_spatial_references (srid NUMBER(38), sr_name NVARCHAR2(128), cs_id NUMBER(38))
/
CREATE TABLE sde.sde_archives (archiving_regid NUMBER(38), history_regid NUMBER(38))
/
CREATE TABLE sde.gdb_items_vw (physicalname NVARCHAR2(226), definition CLOB)
/
CREATE SEQUENCE sde.next_id
/
CREATE TYPE sde.st_geometry AS OBJECT (srid NUMBER, points BLOB)
/
CREATE FUNCTION sde.st_geomfromwkb(wkb IN BLOB, srid IN NUMBER) RETURN sde.st_geometry DETERMINISTIC IS
BEGIN
  IF dbms_lob.getlength(wkb) < 21 THEN
    raise_application_error(-20004, 'Error generating shape from WKB');
  END IF;
  RETURN sde.st_geometry(srid, wkb);
END;
/
CREATE PACKAGE sde.gdb_util AS
  FUNCTION next_rowid(owner IN NVARCHAR2, tab IN NVARCHAR2) RETURN NUMBER;
END;
/
CREATE PACKAGE BODY sde.gdb_util AS
  FUNCTION next_rowid(owner IN NVARCHAR2, tab IN NVARCHAR2) RETURN NUMBER IS
  BEGIN
    RETURN sde.next_id.NEXTVAL;
  END;
END;
/
GRANT EXECUTE ON sde.st_geometry TO PUBLIC
/
GRANT EXECUTE ON sde.st_geomfromwkb TO PUBLIC
/
GRANT EXECUTE ON sde.gdb_util TO PUBLIC
/
GRANT SELECT ON sde.table_registry TO PUBLIC
/
GRANT SELECT ON sde.st_geometry_columns TO PUBLIC
/
GRANT SELECT ON sde.st_spatial_references TO PUBLIC
/
GRANT SELECT ON sde.sde_archives TO PUBLIC
/
GRANT SELECT ON sde.gdb_items_vw TO PUBLIC
/
