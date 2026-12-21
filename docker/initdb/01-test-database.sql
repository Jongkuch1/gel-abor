-- Runs once, when the Docker volume is first created.
-- Creates a second database used only by the integration tests.
CREATE DATABASE gelabor_test OWNER gelabor;
