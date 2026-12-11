import { type EditorSnippet } from './vueSnippets.js';

/** Back dos projetos dela: Django + DRF, django-filter, pytest-django, Celery e Pydantic. */
export const PYTHON_SNIPPETS: ReadonlyArray<EditorSnippet> = [
  {
    prefix: 'dmodel',
    description: 'Model do Django',
    body: [
      'class ${1:Name}(models.Model):',
      '    ${2:name} = models.${3:CharField}(${4:max_length=255})',
      '    created_at = models.DateTimeField(auto_now_add=True)',
      '',
      '    class Meta:',
      "        ordering = ['-created_at']",
      '',
      '    def __str__(self):',
      '        return self.${2:name}$0'
    ]
  },
  {
    prefix: 'dserializer',
    description: 'ModelSerializer do DRF',
    body: [
      'class ${1:Name}Serializer(serializers.ModelSerializer):',
      '    class Meta:',
      '        model = ${1:Name}',
      "        fields = [${2:'id'}]$0"
    ]
  },
  {
    prefix: 'dviewset',
    description: 'ModelViewSet do DRF com registro no router',
    body: [
      'class ${1:Name}ViewSet(viewsets.ModelViewSet):',
      '    queryset = ${1:Name}.objects.all()',
      '    serializer_class = ${1:Name}Serializer',
      '    permission_classes = [${2:IsAuthenticated}]$0',
      '',
      '',
      "# router.register(r'${3:names}', ${1:Name}ViewSet)"
    ]
  },
  {
    prefix: 'dapiview',
    description: 'APIView do DRF',
    body: [
      'class ${1:Name}View(APIView):',
      '    permission_classes = [${2:IsAuthenticated}]',
      '',
      '    def ${3:get}(self, request${4}):',
      '        $0',
      '        return Response(${5:{}})'
    ]
  },
  {
    prefix: 'dfilter',
    description: 'FilterSet do django-filter',
    body: [
      'class ${1:Name}Filter(df.FilterSet):',
      "    ${2:name} = df.CharFilter(lookup_expr='${3:icontains}')",
      '',
      '    class Meta:',
      '        model = ${1:Name}',
      "        fields = ['${2:name}']$0"
    ]
  },
  {
    prefix: 'dtest',
    description: 'Teste pytest com banco (django_db)',
    body: ['@pytest.mark.django_db', 'def test_${1:faz_algo}(${2:api_client}):', '    $0']
  },
  {
    prefix: 'dfixture',
    description: 'Fixture pytest: APIClient autenticado',
    body: [
      '@pytest.fixture',
      'def ${1:api_client}(${2:user}):',
      '    client = APIClient()',
      '    client.force_authenticate(user=${2:user})',
      '    return client$0'
    ]
  },
  {
    prefix: 'dtask',
    description: 'Tarefa Celery (@shared_task)',
    body: ['@shared_task', 'def ${1:task_name}(${2}):', '    $0']
  },
  {
    prefix: 'pmodel',
    description: 'BaseModel do Pydantic',
    body: ['class ${1:Name}(BaseModel):', '    ${2:name}: ${3:str}$0']
  }
];
