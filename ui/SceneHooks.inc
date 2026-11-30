
        bool ModernPhysicsReady() const { return m_pMapManagerAccessor && m_physicsBridge.Ready() && m_physicsGeneration==m_pMapManagerAccessor->GetCollisionOverlayGeneration(); }
        void ModernCompile() { CompileCurrentMap(); }
        void ModernLoadPhysics() { LoadPhysicsSnapshot(); }
        void ModernLoadOverlay() { LoadCollisionOverlay(); }
        void ModernClearOverlay() { m_collisionOverlay = {}; }
        void ModernToggleCollision() { SetObjectCollisionRendering(!m_bObjectCollisionRenderingOn); }
