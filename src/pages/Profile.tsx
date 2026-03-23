import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";

const ProfilePage = () => {
  const { user } = useAuth();
  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [bio, setBio] = useState("");

  useEffect(() => {
    if (!user) return;

    supabase
      .from("profiles")
      .select("full_name, headline, target_role, bio")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        setFullName(data?.full_name ?? "");
        setHeadline(data?.headline ?? "");
        setTargetRole(data?.target_role ?? "");
        setBio(data?.bio ?? "");
      });
  }, [user]);

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;

    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, headline, target_role: targetRole, bio })
      .eq("user_id", user.id);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Profile updated.");
  };

  return (
    <div className="app-card p-4 animate-enter">
      <p className="text-muted text-uppercase small mb-2">Personal brand</p>
      <h1 className="h4 fw-bold mb-3">Profile</h1>
      <form className="d-grid gap-3" onSubmit={onSave}>
        <div>
          <Label htmlFor="profile-name">Full Name</Label>
          <Input id="profile-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="profile-headline">Headline</Label>
          <Input id="profile-headline" value={headline} onChange={(e) => setHeadline(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="profile-role">Target Role</Label>
          <Input id="profile-role" value={targetRole} onChange={(e) => setTargetRole(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="profile-bio">Bio</Label>
          <Textarea id="profile-bio" rows={4} value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>
        <Button type="submit" variant="hero">
          Save Profile
        </Button>
      </form>
    </div>
  );
};

export default ProfilePage;
