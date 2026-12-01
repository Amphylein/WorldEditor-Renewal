## W9 optional environment

After environment load. New maps default to None; a texture set remains required. Optional MSENV selection can be cleared. Creation and Save Map omit the Environment key when empty; the shared loader clears the previous name before reading settings. Editor defaults initialized by W9 environment export remain active, with no skybox textures. Existing selected MSENV files still validated. Legacy MFC creation dialog is unchanged. Game-client default/fallback environment behavior requires separate native acceptance.

Test create without an environment directory, open/save/reopen, switch from textured map to blank map, assign MSENV later, create with selected MSENV. Native Windows acceptance pending.
